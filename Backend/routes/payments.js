// routes/payments.js — Razorpay subscription billing for SaaS customers.
//
// Trust model:
//  - Prices and Razorpay plan IDs come only from server config
//    (config/billingProducts.js + env). The same flow serves every product.
//  - Access (accessActive) is granted only after Razorpay confirms the
//    subscription is "active" — via a server-side API lookup after a verified
//    checkout signature, or via a signature-verified webhook. Client-supplied
//    payment status is never trusted.
//  - Every customer query is scoped to req.customer._id.
import crypto from "crypto";
import express from "express";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import Subscription, { SUBSCRIPTION_STATUSES } from "../models/Subscription.js";
import Customer from "../models/Customer.js";
import PaymentEvent from "../models/PaymentEvent.js";
import { requireCustomer } from "../middleware/customerAuth.js";
import { BILLING_PRODUCTS, getProductUrl, getPurchasablePlan } from "../config/billingProducts.js";
import { isValidGstin, normalizeGstin } from "../utils/gstin.js";
import { isLocalTestRuntime } from "../utils/localTestSafety.js";

const router = express.Router();

const RAZORPAY_API = "https://api.razorpay.com/v1";
const CURRENCY = "INR";

const PLAN_ID_RE = /^plan_[A-Za-z0-9]+$/;
const SUB_ID_RE = /^sub_[A-Za-z0-9]+$/;
const PAY_ID_RE = /^pay_[A-Za-z0-9]+$/;
const SIG_RE = /^[a-f0-9]{64}$/;
const STALE_CLAIM_MS = 5 * 60 * 1000;
const TEMP_COMBO_STARTER_AMOUNT_PAISE = 1000;
const LOCAL_COMBO_STARTER_PLAN_ID = "plan_LOCALCOMBOSTARTER";

const SAFE_FIELDS =
  "product tier environment status paymentStatus accessActive amountPaise currency gstin billingCompany " +
  "razorpaySubscriptionId localTest currentStart currentEnd chargeAt cancelledAt endedAt createdAt updatedAt";

/* ------------------------------ helpers ------------------------------ */

const str = (v) => (typeof v === "string" ? v.trim() : "");

const hmacHex = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");

/** Constant-time compare of two hex signatures. */
const signatureMatches = (expectedHex, givenHex) => {
  if (typeof givenHex !== "string" || !SIG_RE.test(givenHex)) return false;
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(givenHex, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

/** Razorpay API credentials and environment, or null if not (correctly) configured. */
export function getRazorpayConfig(product, requiredEnvironment) {
  if (
    product === "combo" &&
    requiredEnvironment !== "live" &&
    process.env.COMBO_TEST_MODE === "true"
  ) {
    const testKeyId = process.env.RAZORPAY_TEST_KEY_ID;
    const testKeySecret = process.env.RAZORPAY_TEST_KEY_SECRET;
    if (!testKeyId?.startsWith("rzp_test_") || !testKeySecret) return null;
    return { keyId: testKeyId, keySecret: testKeySecret, environment: "test" };
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  const environment = keyId.startsWith("rzp_live_") ? "live" : keyId.startsWith("rzp_test_") ? "test" : null;
  if (process.env.BACKEND_LOCAL_TEST === "true" && environment === "live") return null;
  if (!environment || (requiredEnvironment && environment !== requiredEnvironment)) return null;
  return { keyId, keySecret, environment };
}

function getTemporaryComboStarterPlanId() {
  const planId = str(process.env.COMBO_LIVE_STARTER_TEST_PLAN_ID);
  return PLAN_ID_RE.test(planId) ? planId : null;
}

function isTemporaryComboStarterSubscription(sub) {
  const planId = getTemporaryComboStarterPlanId();
  return Boolean(
    planId &&
    sub?.product === "combo" &&
    sub?.tier === "starter" &&
    sub?.environment === "live" &&
    sub?.razorpayPlanId === planId
  );
}

function getSubscriptionRazorpayConfig(sub) {
  return getRazorpayConfig(
    sub?.product,
    isTemporaryComboStarterSubscription(sub) ? "live" : undefined
  );
}

/** Plan ID from env, e.g. RAZORPAY_PLAN_COMBO_STARTER_TEST. Null if missing/malformed. */
export function getPlanId(product, tier, environment) {
  const names = [`RAZORPAY_PLAN_${product}_${tier}_${environment}`];
  if (product === "combo") {
    names.push(`RAZORPAY_PLAN_CRM_ERP_${tier}_${environment}`);
  }
  for (const name of names) {
    const planId = str(process.env[name.toUpperCase()]);
    if (PLAN_ID_RE.test(planId)) return planId;
  }
  return null;
}

async function razorpayRequest(config, method, path, body) {
  const auth = Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64");
  const res = await fetch(`${RAZORPAY_API}${path}`, {
    method,
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Razorpay ${method} ${path.split("/")[1]} failed (${res.status})`);
    err.razorpay = true;
    throw err;
  }
  return data;
}

const toDate = (unixSeconds) => (Number.isFinite(unixSeconds) && unixSeconds > 0 ? new Date(unixSeconds * 1000) : undefined);

/** Fields mirrored from a trusted Razorpay subscription entity. */
function subscriptionFieldsFromEntity(entity) {
  const fields = {};
  if (SUBSCRIPTION_STATUSES.includes(entity.status)) {
    fields.status = entity.status;
    fields.accessActive = entity.status === "active";
  }
  const map = { currentStart: "current_start", currentEnd: "current_end", chargeAt: "charge_at", endedAt: "ended_at" };
  for (const [key, src] of Object.entries(map)) {
    const d = toDate(entity[src]);
    if (d) fields[key] = d;
  }
  if (entity.status === "cancelled") fields.cancelledAt = toDate(entity.ended_at) || new Date();
  if (entity.customer_id) fields.razorpayCustomerId = String(entity.customer_id);
  return fields;
}

// A missed renewal webhook must not extend access indefinitely: access ends this
// long after the paid period (currentEnd) unless Razorpay confirms a renewal.
const ACCESS_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * The single access rule for every product: Razorpay-confirmed "active", flagged
 * by trusted server code, within the paid period, and from the Razorpay
 * environment selected for that product. Everything else — created,
 * authenticated, pending, halted, paused, cancelled, completed, expired — has no access.
 */
export function hasActiveAccess(sub, now = Date.now()) {
  if (sub?.localTest) return false;
  const environment = getSubscriptionRazorpayConfig(sub)?.environment;
  if (!sub?.accessActive || sub.status !== "active" || !environment || sub.environment !== environment) return false;
  if (sub.currentEnd && new Date(sub.currentEnd).getTime() + ACCESS_GRACE_MS < now) return false;
  return true;
}

// Statuses where the customer can resume or retry payment.
const RETRYABLE_STATUSES = new Set(["created", "authenticated", "pending", "halted"]);

/** Customer-facing view of a subscription, identical for every product. */
function toCustomerView(sub) {
  const product = BILLING_PRODUCTS[sub.product];
  const active = hasActiveAccess(sub);
  return {
    ...sub,
    accessActive: active,
    productLabel: product?.label || sub.product,
    planName: product?.plans[sub.tier]?.name || sub.tier,
    canRetry: !sub.localTest && !active && RETRYABLE_STATUSES.has(sub.status),
    // Product URL is only revealed once access is verified.
    accessUrl: active ? getProductUrl(sub.product) : null,
  };
}

const checkoutPayload = (config, rzpSubId, customer) => ({
  key: config.keyId, // publishable key id only — never the secret
  subscription_id: rzpSubId,
  name: "ReadyTech Solutions",
  prefill: { name: customer.name, email: customer.email },
});

const localTestCheckoutPayload = (rzpSubId) => ({
  localTest: true,
  subscription_id: rzpSubId,
});

/* --------------------------- customer routes --------------------------- */

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, msg: "Too many requests. Please try again later." },
});

const unavailable = (res) =>
  res.status(503).json({ success: false, msg: "Online checkout is not available right now. Please contact sales." });

/**
 * @route POST /api/payments/subscriptions
 * @body  { product, plan, gstin, company, phone? } — the "Request Access" form.
 * Creates (or resumes) a Razorpay subscription for an enabled product/plan from server-side pricing.
 */
router.post("/subscriptions", checkoutLimiter, requireCustomer, async (req, res) => {
  const product = str(req.body?.product).toLowerCase();
  const tier = str(req.body?.plan).toLowerCase();
  const gstin = normalizeGstin(req.body?.gstin);
  const billingCompany = str(req.body?.company);
  const billingPhone = str(req.body?.phone);

  const purchasable = getPurchasablePlan(product, tier);
  if (!purchasable) {
    return res.status(400).json({ success: false, msg: "This plan is not available for online purchase. Please contact sales." });
  }
  if (!isValidGstin(gstin)) {
    return res.status(400).json({ success: false, msg: "Please enter a valid GSTIN." });
  }
  if (!billingCompany || billingCompany.length > 150 || billingPhone.length > 20) {
    return res.status(400).json({ success: false, msg: "Please enter your registered company name." });
  }
  const localTestRequested = process.env.BACKEND_LOCAL_TEST === "true";
  const localTestRuntime = isLocalTestRuntime();
  if (localTestRequested && !localTestRuntime) return unavailable(res);
  const isLocalComboStarterMock =
    localTestRuntime && product === "combo" && tier === "starter";
  const temporaryCustomerId = str(process.env.COMBO_LIVE_STARTER_TEST_CUSTOMER_ID);
  const isTemporaryComboStarter =
    !localTestRequested &&
    product === "combo" &&
    tier === "starter" &&
    mongoose.isValidObjectId(temporaryCustomerId) &&
    String(req.customer._id).toLowerCase() === temporaryCustomerId.toLowerCase();
  const config = isLocalComboStarterMock
    ? { keyId: null, keySecret: null, environment: "test" }
    : isTemporaryComboStarter
      ? getRazorpayConfig(product, "live")
      : getRazorpayConfig(product);
  const planId = isLocalComboStarterMock
    ? LOCAL_COMBO_STARTER_PLAN_ID
    : isTemporaryComboStarter
      ? getTemporaryComboStarterPlanId()
      : config && getPlanId(product, tier, config.environment);
  if (!config || !planId) return unavailable(res);
  if (
    product === "combo" &&
    config.environment === "live" &&
    process.env.COMBO_PRODUCTION_ENABLED !== "true" &&
    !isTemporaryComboStarter
  ) {
    return unavailable(res);
  }
  let amountPaise = isTemporaryComboStarter
    ? TEMP_COMBO_STARTER_AMOUNT_PAISE
    : purchasable.plan.amountPaise;
  if (
    !isLocalComboStarterMock &&
    !isTemporaryComboStarter &&
    product === "combo" &&
    config.environment === "test" &&
    process.env.COMBO_TEST_MODE === "true"
  ) {
    const testAmount = Number.parseInt(process.env.COMBO_TEST_AMOUNT_PAISE, 10);
    amountPaise = Number.isInteger(testAmount) && testAmount > 0 ? testAmount : 1000;
  }

  try {
    const existing = await Subscription.findOne({ customer: req.customer._id, product, accessActive: true });
    if (existing && hasActiveAccess(existing)) {
      return res.status(409).json({ success: false, msg: "You already have an active subscription for this product." });
    }

    // Resume an unpaid checkout for the same plan instead of creating duplicates.
    const unpaid = await Subscription.findOne({
      customer: req.customer._id,
      product,
      tier,
      environment: config.environment,
      razorpayPlanId: planId,
      status: "created",
      ...(isLocalComboStarterMock ? { localTest: true } : {}),
    });
    if (unpaid) {
      unpaid.set({ gstin, billingCompany, billingPhone: billingPhone || undefined });
      await unpaid.save();
      return res.status(200).json({
        success: true,
        checkout: isLocalComboStarterMock
          ? localTestCheckoutPayload(unpaid.razorpaySubscriptionId)
          : checkoutPayload(config, unpaid.razorpaySubscriptionId, req.customer),
        subscription: {
          id: unpaid._id,
          product,
          plan: tier,
          amountPaise,
          currency: CURRENCY,
          status: unpaid.status,
          ...(isLocalComboStarterMock ? { localTest: true } : {}),
        },
      });
    }

    let rzpSub;
    if (isLocalComboStarterMock) {
      rzpSub = { id: `local_sub_${crypto.randomBytes(12).toString("hex")}` };
    } else {
      // Guard against a misconfigured plan ID: the Razorpay plan must charge exactly our price.
      const plan = await razorpayRequest(config, "GET", `/plans/${planId}`);
      if (plan?.item?.amount !== amountPaise || plan?.item?.currency !== CURRENCY || plan?.period !== "monthly") {
        console.error(`PAYMENTS CONFIG ERROR: Razorpay plan for ${product}/${tier} does not match server pricing`);
        return unavailable(res);
      }

      const totalCount = isTemporaryComboStarter
        ? 1
        : Number.parseInt(process.env.RAZORPAY_SUBSCRIPTION_TOTAL_COUNT, 10) || 120;
      rzpSub = await razorpayRequest(config, "POST", "/subscriptions", {
        plan_id: planId,
        total_count: totalCount,
        customer_notify: 1,
        notes: { customerId: String(req.customer._id), product, tier },
      });
      if (!SUB_ID_RE.test(rzpSub?.id || "")) throw new Error("Razorpay returned an invalid subscription id");
    }

    const sub = await Subscription.create({
      customer: req.customer._id,
      product,
      tier,
      environment: config.environment,
      razorpayPlanId: planId,
      razorpaySubscriptionId: rzpSub.id,
      amountPaise,
      currency: CURRENCY,
      gstin,
      billingCompany,
      billingPhone: billingPhone || undefined,
      status: "created",
      accessActive: false,
      localTest: isLocalComboStarterMock,
    });

    res.status(201).json({
      success: true,
      checkout: isLocalComboStarterMock
        ? localTestCheckoutPayload(rzpSub.id)
        : checkoutPayload(config, rzpSub.id, req.customer),
      subscription: {
        id: sub._id,
        product,
        plan: tier,
        amountPaise,
        currency: CURRENCY,
        status: sub.status,
        ...(isLocalComboStarterMock ? { localTest: true } : {}),
      },
    });
  } catch (err) {
    console.error("PAYMENTS CREATE ERROR:", err.message);
    res.status(err.razorpay ? 502 : 500).json({ success: false, msg: "Could not start checkout. Please try again." });
  }
});

/**
 * @route POST /api/payments/verify
 * @body  { razorpay_payment_id, razorpay_subscription_id, razorpay_signature } from Razorpay Checkout
 * Verifies the checkout signature, then confirms status with the Razorpay API before granting access.
 */
router.post("/verify", checkoutLimiter, requireCustomer, async (req, res) => {
  const paymentId = str(req.body?.razorpay_payment_id);
  const rzpSubId = str(req.body?.razorpay_subscription_id);
  const signature = str(req.body?.razorpay_signature);
  if (!PAY_ID_RE.test(paymentId) || !SUB_ID_RE.test(rzpSubId) || !SIG_RE.test(signature)) {
    return res.status(400).json({ success: false, msg: "Invalid payment details." });
  }

  try {
    const sub = await Subscription.findOne({ razorpaySubscriptionId: rzpSubId, customer: req.customer._id });
    if (!sub) return res.status(404).json({ success: false, msg: "Subscription not found." });
    if (sub.localTest) return res.status(409).json({ success: false, msg: "Local mock subscriptions cannot be verified." });
    const config = getSubscriptionRazorpayConfig(sub);
    if (!config) return unavailable(res);
    if (sub.environment !== config.environment) {
      return res.status(409).json({ success: false, msg: "Subscription environment does not match this checkout." });
    }

    if (!signatureMatches(hmacHex(config.keySecret, `${paymentId}|${rzpSubId}`), signature)) {
      return res.status(400).json({ success: false, msg: "Payment verification failed." });
    }

    // Signature is authentic; still take status from Razorpay itself, never from the client.
    const entity = await razorpayRequest(config, "GET", `/subscriptions/${rzpSubId}`);
    if (entity?.id !== rzpSubId || entity?.plan_id !== sub.razorpayPlanId) {
      throw new Error("Razorpay subscription does not match local record");
    }

    const fields = subscriptionFieldsFromEntity(entity);
    const update = { ...fields, lastPaymentId: paymentId };
    if (fields.accessActive) {
      update.paymentStatus = "captured";
      update.lastPaymentAt = new Date();
    } else if (sub.paymentStatus === "none") {
      update.paymentStatus = "authorized";
    }

    const updated = await Subscription.findOneAndUpdate(
      { _id: sub._id, customer: req.customer._id },
      { $set: update },
      { new: true, projection: SAFE_FIELDS }
    ).lean();

    const view = updated && toCustomerView(updated);
    res.json({
      success: true,
      msg: view?.accessActive
        ? "Payment verified. Your subscription is active."
        : "Payment received. Your subscription will activate once Razorpay confirms the charge.",
      subscription: view,
    });
  } catch (err) {
    console.error("PAYMENTS VERIFY ERROR:", err.message);
    res.status(err.razorpay ? 502 : 500).json({ success: false, msg: "Could not verify payment. Please try again." });
  }
});

/** @route GET /api/payments/subscriptions — the logged-in customer's subscriptions only. */
router.get("/subscriptions", requireCustomer, async (req, res) => {
  try {
    const subscriptions = await Subscription.forCustomer(req.customer._id)
      .select(SAFE_FIELDS)
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, subscriptions: subscriptions.map(toCustomerView) });
  } catch (err) {
    console.error("PAYMENTS LIST ERROR:", err.message);
    res.status(500).json({ success: false, msg: "Server error" });
  }
});

/** @route GET /api/payments/subscriptions/:id — status of one of the customer's own subscriptions. */
router.get("/subscriptions/:id", requireCustomer, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, msg: "Subscription not found." });
  }
  try {
    const subscription = await Subscription.findOne({ _id: req.params.id, customer: req.customer._id })
      .select(SAFE_FIELDS)
      .lean();
    if (!subscription) return res.status(404).json({ success: false, msg: "Subscription not found." });
    res.json({ success: true, subscription: toCustomerView(subscription) });
  } catch (err) {
    console.error("PAYMENTS STATUS ERROR:", err.message);
    res.status(500).json({ success: false, msg: "Server error" });
  }
});

/**
 * @route POST /api/payments/subscriptions/:id/retry
 * Re-syncs an owned, not-yet-active subscription with Razorpay and returns the next step:
 *  - "checkout": reopen Razorpay Checkout (unpaid)
 *  - "payment_link": Razorpay-hosted page to retry a failed/pending charge
 *  - "awaiting_confirmation": payment authorised, waiting for Razorpay to charge
 *  - "active": access already granted
 */
router.post("/subscriptions/:id/retry", checkoutLimiter, requireCustomer, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, msg: "Subscription not found." });
  }
  try {
    const sub = await Subscription.findOne({ _id: req.params.id, customer: req.customer._id });
    if (!sub) return res.status(404).json({ success: false, msg: "Subscription not found." });
    if (sub.localTest) return res.status(409).json({ success: false, msg: "Local mock subscriptions cannot be retried." });
    const config = getSubscriptionRazorpayConfig(sub);
    if (!config) return unavailable(res);
    if (sub.environment !== config.environment) return unavailable(res);

    const entity = await razorpayRequest(config, "GET", `/subscriptions/${sub.razorpaySubscriptionId}`);
    if (entity?.id !== sub.razorpaySubscriptionId || entity?.plan_id !== sub.razorpayPlanId) {
      throw new Error("Razorpay subscription does not match local record");
    }

    const updated = await Subscription.findOneAndUpdate(
      { _id: sub._id, customer: req.customer._id },
      { $set: subscriptionFieldsFromEntity(entity) },
      { new: true, projection: SAFE_FIELDS }
    ).lean();
    if (!updated) return res.status(404).json({ success: false, msg: "Subscription not found." });
    const subscription = toCustomerView(updated);

    if (subscription.accessActive) return res.json({ success: true, next: "active", subscription });
    if (updated.status === "created") {
      return res.json({ success: true, next: "checkout", checkout: checkoutPayload(config, entity.id, req.customer), subscription });
    }
    if (updated.status === "authenticated") return res.json({ success: true, next: "awaiting_confirmation", subscription });
    if (["pending", "halted"].includes(updated.status) && typeof entity.short_url === "string" && entity.short_url.startsWith("https://")) {
      return res.json({ success: true, next: "payment_link", paymentLink: entity.short_url, subscription });
    }
    res.status(409).json({
      success: false,
      msg: "This subscription can no longer be paid. Please choose a plan again.",
      subscription,
    });
  } catch (err) {
    console.error("PAYMENTS RETRY ERROR:", err.message);
    res.status(err.razorpay ? 502 : 500).json({ success: false, msg: "Could not retry payment. Please try again." });
  }
});

/* ------------------------ product entitlement check ------------------------ */

/**
 * @route GET /api/payments/entitlements/:product?email=<customer email>
 * Server-to-server only: the CRM/ERP product backend calls this on login/session
 * refresh with header `X-Entitlement-Key: <ENTITLEMENT_KEY_<PRODUCT>>` (a separate
 * secret per product, so one product cannot query another). Never call from a browser.
 */
router.get("/entitlements/:product", async (req, res) => {
  const product = str(req.params.product).toLowerCase();
  if (!Object.hasOwn(BILLING_PRODUCTS, product) || !BILLING_PRODUCTS[product].enabled) {
    return res.status(404).json({ success: false });
  }
  const expected = process.env[`ENTITLEMENT_KEY_${product.toUpperCase()}`];
  if (!expected || expected.length < 32) return res.status(503).json({ success: false });
  const given = Buffer.from(str(req.get("x-entitlement-key")));
  const want = Buffer.from(expected);
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) {
    return res.status(401).json({ success: false });
  }

  const email = str(req.query.email).toLowerCase();
  if (!email || email.length > 254) return res.status(400).json({ success: false });

  try {
    const customer = await Customer.findOne({ email, status: "active" });
    const subs = customer
      ? await Subscription.forCustomer(customer._id, { product }).select(SAFE_FIELDS).lean()
      : [];
    const current = subs.find((s) => hasActiveAccess(s));
    res.json({
      success: true,
      active: Boolean(current),
      plan: current?.tier ?? null,
      currentEnd: current?.currentEnd ?? null,
    });
  } catch (err) {
    console.error("PAYMENTS ENTITLEMENT ERROR:", err.message);
    res.status(500).json({ success: false });
  }
});

/* ------------------------------- webhook ------------------------------- */

const HANDLED_EVENTS = new Set([
  "subscription.authenticated",
  "subscription.activated",
  "subscription.charged",
  "subscription.pending",
  "subscription.halted",
  "subscription.paused",
  "subscription.resumed",
  "subscription.cancelled",
  "subscription.completed",
]);

const webhookConfig = () => {
  const environment = process.env.RAZORPAY_WEBHOOK_ENVIRONMENT;
  if (environment !== "test" && environment !== "live") return null;
  const secret = environment === "test"
    ? process.env.RAZORPAY_TEST_WEBHOOK_SECRET
    : process.env.RAZORPAY_WEBHOOK_SECRET;
  return secret ? { environment, secret } : null;
};

/** Records the event once; returns true if this request owns processing it. */
async function claimEvent(eventId, body, rzpSubId, rzpPaymentId) {
  try {
    await PaymentEvent.create({
      eventId,
      event: body.event,
      razorpaySubscriptionId: rzpSubId,
      razorpayPaymentId: rzpPaymentId,
      payload: body,
    });
    return true;
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }
  // Duplicate delivery: only re-run events that previously failed or were abandoned mid-processing.
  const reclaimed = await PaymentEvent.findOneAndUpdate(
    {
      eventId,
      $or: [{ status: "failed" }, { status: "received", receivedAt: { $lt: new Date(Date.now() - STALE_CLAIM_MS) } }],
    },
    { $set: { status: "received", receivedAt: new Date() }, $inc: { retryCount: 1 } }
  );
  return Boolean(reclaimed);
}

/** Applies a verified subscription.* event. Returns { status, subscription?, error? } for the event log. */
async function applySubscriptionEvent(body, environment, matchedSubscription) {
  const entity = body.payload?.subscription?.entity;
  if (!entity?.id) return { status: "ignored", error: "No subscription entity" };

  const sub = matchedSubscription || await Subscription.findOne({ razorpaySubscriptionId: entity.id });
  if (!sub) return { status: "ignored", error: "Unknown subscription" };
  if (sub.localTest) return { status: "ignored", error: "Local mock subscription" };
  if (sub.environment !== environment) {
    return { status: "ignored", error: "Webhook environment does not match subscription" };
  }
  if (entity.plan_id !== sub.razorpayPlanId) {
    return { status: "failed", subscription: sub._id, error: "Plan mismatch; access not granted" };
  }

  const fields = subscriptionFieldsFromEntity(entity);
  const payment = body.payload?.payment?.entity;

  if (body.event === "subscription.charged") {
    if (!payment?.id || payment.amount !== sub.amountPaise || payment.currency !== sub.currency) {
      return { status: "failed", subscription: sub._id, error: "Charged amount does not match server pricing" };
    }
    Object.assign(fields, {
      lastPaymentId: payment.id,
      lastPaymentAt: toDate(payment.created_at) || new Date(),
      paymentStatus: payment.status === "captured" ? "captured" : "authorized",
    });
  }

  const eventAt = toDate(body.created_at) || new Date();
  // Ignore events older than the last one applied, and never let a late
  // "authenticated" event downgrade a subscription that is already further along.
  const filter = {
    _id: sub._id,
    environment,
    $or: [{ lastEventAt: { $exists: false } }, { lastEventAt: null }, { lastEventAt: { $lte: eventAt } }],
  };
  if (body.event === "subscription.authenticated") filter.status = { $in: ["created", "authenticated"] };

  const result = await Subscription.updateOne(filter, {
    $set: { ...fields, lastEventAt: eventAt, lastEventId: body.__eventId },
  });
  if (!result.matchedCount) return { status: "ignored", subscription: sub._id, error: "Out-of-order event" };
  return { status: "processed", subscription: sub._id };
}

/**
 * POST /api/payments/webhook — mounted in server.js with express.raw() BEFORE express.json(),
 * so req.body is the exact raw Buffer Razorpay signed.
 */
export async function razorpayWebhookHandler(req, res) {
  const config = webhookConfig();
  if (!config) {
    console.error("PAYMENTS WEBHOOK: environment or matching webhook secret is not configured");
    return res.status(503).json({ success: false });
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ success: false, msg: "Invalid payload" });
  }
  if (!signatureMatches(hmacHex(config.secret, req.body), req.get("x-razorpay-signature"))) {
    return res.status(400).json({ success: false, msg: "Invalid signature" });
  }

  let body;
  try {
    body = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).json({ success: false, msg: "Invalid payload" });
  }
  const eventId = str(req.get("x-razorpay-event-id"));
  if (!eventId || eventId.length > 100 || typeof body?.event !== "string") {
    return res.status(400).json({ success: false, msg: "Invalid event" });
  }

  const rzpSubId = str(body.payload?.subscription?.entity?.id) || undefined;
  const rzpPaymentId = str(body.payload?.payment?.entity?.id) || undefined;
  let matchedSubscription;
  if (HANDLED_EVENTS.has(body.event) && rzpSubId) {
    try {
      matchedSubscription = await Subscription.findOne({ razorpaySubscriptionId: rzpSubId });
    } catch (err) {
      console.error("PAYMENTS WEBHOOK LOOKUP ERROR:", err.message);
      return res.status(500).json({ success: false });
    }
    if (!matchedSubscription || matchedSubscription.environment !== config.environment) {
      return res.json({ success: true, ignored: true });
    }
    if (matchedSubscription.localTest) {
      return res.json({ success: true, ignored: true });
    }
  }

  let claimed;
  try {
    claimed = await claimEvent(eventId, body, rzpSubId, rzpPaymentId);
  } catch (err) {
    console.error("PAYMENTS WEBHOOK STORE ERROR:", err.message);
    return res.status(500).json({ success: false });
  }
  if (!claimed) return res.json({ success: true, duplicate: true });

  try {
    const outcome = HANDLED_EVENTS.has(body.event)
      ? await applySubscriptionEvent({ ...body, __eventId: eventId }, config.environment, matchedSubscription)
      : { status: "ignored" };
    await PaymentEvent.updateOne(
      { eventId },
      { $set: { status: outcome.status, subscription: outcome.subscription ?? null, error: outcome.error, processedAt: new Date() } }
    );
    res.json({ success: true });
  } catch (err) {
    console.error("PAYMENTS WEBHOOK PROCESS ERROR:", err.message);
    await PaymentEvent.updateOne({ eventId }, { $set: { status: "failed", error: String(err.message).slice(0, 1000) } }).catch(
      () => {}
    );
    res.status(500).json({ success: false }); // Razorpay retries; the failed event can be reclaimed
  }
}

export default router;

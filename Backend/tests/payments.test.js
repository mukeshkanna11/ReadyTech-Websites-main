// Razorpay payment route tests. DB calls are mocked with jest.spyOn and Razorpay
// HTTP calls by mocking global fetch — no MongoDB, no network, no real payments.
import { jest } from "@jest/globals";
import crypto from "crypto";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";

const ENV = {
  JWT_SECRET: "staff-secret-for-tests-only-0000000000",
  CUSTOMER_JWT_SECRET: "customer-secret-for-tests-only-1111111111",
  RAZORPAY_TEST_KEY_ID: "rzp_test_FAKEKEY000",
  RAZORPAY_TEST_KEY_SECRET: "fake-key-secret-for-tests",
  RAZORPAY_KEY_ID: "rzp_test_FAKEKEY000",
  RAZORPAY_KEY_SECRET: "fake-key-secret-for-tests",
  RAZORPAY_TEST_WEBHOOK_SECRET: "fake-test-webhook-secret-for-tests",
  RAZORPAY_WEBHOOK_SECRET: "fake-live-webhook-secret-for-tests",
  RAZORPAY_WEBHOOK_ENVIRONMENT: "test",
  RAZORPAY_PLAN_CRM_PROFESSIONAL_TEST: "plan_TESTCRMPRO",
  COMBO_CHECKOUT_ENABLED: "true",
  COMBO_TEST_MODE: "true",
  COMBO_TEST_AMOUNT_PAISE: "1000",
  RAZORPAY_PLAN_COMBO_STARTER_TEST: "plan_UF4I2GTY2DuUbI",
  RAZORPAY_PLAN_COMBO_PROFESSIONAL_TEST: "plan_UF4jxyHKPxk7a6",
  RAZORPAY_PLAN_COMBO_BUSINESS_TEST: "plan_UF4kjfAPOTx6Ld",
  COMBO_LIVE_STARTER_TEST_CUSTOMER_ID: "",
  COMBO_LIVE_STARTER_TEST_PLAN_ID: "",
  RAZORPAY_PLAN_COMBO_STARTER_LIVE: "",
  RAZORPAY_SUBSCRIPTION_TOTAL_COUNT: "120",
  COMBO_PRODUCTION_ENABLED: "",
  NODE_ENV: "test",
  BACKEND_LOCAL_TEST: "",
  BACKEND_ENV_FILE: "",
};
Object.assign(process.env, ENV);

const { default: Customer } = await import("../models/Customer.js");
const { default: Subscription } = await import("../models/Subscription.js");
const { default: PaymentEvent } = await import("../models/PaymentEvent.js");
const { default: paymentsRoutes, razorpayWebhookHandler, hasActiveAccess, getPlanId } = await import("../routes/payments.js");
const { BILLING_PRODUCTS, getProductUrl } = await import("../config/billingProducts.js");
const { isValidGstin } = await import("../utils/gstin.js");
const { isValidGstin: frontendIsValidGstin } = await import("../../Frontend/src/utils/gstin.js");
const { signCustomerToken } = await import("../middleware/customerAuth.js");
const { LOCAL_TEST_ENV_FILE } = await import("../utils/localTestSafety.js");

const app = express();
app.set("trust proxy", 1); // lets each test request use its own client IP for the rate limiter
app.post("/api/payments/webhook", express.raw({ type: "application/json" }), razorpayWebhookHandler);
app.use(express.json());
app.use("/api/payments", paymentsRoutes);

const PLAN = "plan_TESTCRMPRO";
const PRICE = BILLING_PRODUCTS.crm.plans.professional.amountPaise;
const GSTIN = "27AAPFU0939F1ZV";
const REQUEST = { product: "crm", plan: "professional", gstin: GSTIN, company: "Asha Traders" };
const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");

const customer = new Customer({ name: "Asha", email: "asha@example.com", passwordHash: "x" });
let ipCounter = 0;
const auth = (ip = `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`) => ({
  Authorization: `Bearer ${signCustomerToken(customer)}`,
  "X-Forwarded-For": ip,
});

const configureLiveComboStarterTest = (authorizedCustomerId = String(customer._id)) => {
  process.env.COMBO_TEST_MODE = "true";
  process.env.RAZORPAY_KEY_ID = "rzp_live_FAKEKEY000";
  process.env.RAZORPAY_KEY_SECRET = "fake-live-key-secret";
  process.env.COMBO_LIVE_STARTER_TEST_CUSTOMER_ID = authorizedCustomerId;
  process.env.COMBO_LIVE_STARTER_TEST_PLAN_ID = "plan_LIVETEN";
  process.env.RAZORPAY_PLAN_COMBO_STARTER_LIVE = "plan_LIVE6999";
  process.env.COMBO_PRODUCTION_ENABLED = "";
};

const localSub = (overrides = {}) =>
  new Subscription({
    customer: customer._id,
    product: "crm",
    tier: "professional",
    environment: "test",
    razorpayPlanId: PLAN,
    razorpaySubscriptionId: "sub_ABC123",
    amountPaise: PRICE,
    gstin: GSTIN,
    billingCompany: "Asha Traders",
    ...overrides,
  });

const jsonResponse = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });
const mockFetch = (...responses) => {
  const fn = jest.spyOn(globalThis, "fetch");
  for (const r of responses) fn.mockResolvedValueOnce(jsonResponse(r));
  return fn;
};
const lean = (value) => ({ lean: () => Promise.resolve(value) });

beforeEach(() => {
  Object.assign(process.env, ENV);
  jest.spyOn(Customer, "findById").mockResolvedValue(customer);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => mongoose.disconnect());

describe("POST /api/payments/subscriptions", () => {
  test("requires a customer token", async () => {
    const res = await request(app).post("/api/payments/subscriptions").send(REQUEST);
    expect(res.status).toBe(401);
  });

  test("rejects Enterprise, future (not enabled) products, unknown plans and bad GSTINs", async () => {
    const create = jest.spyOn(Subscription, "create");
    const fetch = jest.spyOn(globalThis, "fetch");
    for (const body of [
      { ...REQUEST, plan: "enterprise" },
      { ...REQUEST, product: "growth", plan: "starter" },
      { ...REQUEST, product: "__proto__", plan: "starter" },
      { ...REQUEST, product: { $ne: "" } },
      { ...REQUEST, gstin: undefined },
      { ...REQUEST, gstin: "27AAPFU0939F1ZA" },
      { ...REQUEST, company: "" },
    ]) {
      const res = await request(app).post("/api/payments/subscriptions").set(auth()).send(body);
      expect(res.status).toBe(400);
    }
    expect(create).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  test("fails safely with 503 when the plan ID or keys are not configured", async () => {
    const fetch = jest.spyOn(globalThis, "fetch");
    let res = await request(app).post("/api/payments/subscriptions").set(auth()).send({ ...REQUEST, plan: "starter" }); // no plan ID configured
    expect(res.status).toBe(503);
    delete process.env.RAZORPAY_KEY_SECRET;
    res = await request(app).post("/api/payments/subscriptions").set(auth()).send(REQUEST);
    expect(res.status).toBe(503);
    process.env.RAZORPAY_KEY_SECRET = ENV.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_TEST_KEY_SECRET;
    res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "professional",
      gstin: GSTIN,
      company: "No Combo Test Key",
    });
    expect(res.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("refuses checkout when the Razorpay plan amount differs from server pricing", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    mockFetch({ id: PLAN, period: "monthly", item: { amount: 100, currency: "INR" } });
    const create = jest.spyOn(Subscription, "create");
    const res = await request(app)
      .post("/api/payments/subscriptions")
      .set(auth())
      .send({ ...REQUEST, amountPaise: 100 });
    expect(res.status).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });

  test("creates an inactive subscription from server pricing and returns only the public key", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    const fetch = mockFetch(
      { id: PLAN, period: "monthly", item: { amount: PRICE, currency: "INR" } },
      { id: "sub_NEW1", status: "created", plan_id: PLAN }
    );
    let saved;
    jest.spyOn(Subscription, "create").mockImplementation(async (d) => (saved = d) && localSub(d));

    const res = await request(app)
      .post("/api/payments/subscriptions")
      .set(auth())
      .send({ ...REQUEST, gstin: "27aapfu0939f1zv", amountPaise: 1, razorpayPlanId: "plan_EVIL" });

    expect(res.status).toBe(201);
    expect(JSON.parse(fetch.mock.calls[1][1].body).plan_id).toBe(PLAN);
    expect(saved).toMatchObject({
      customer: customer._id,
      product: "crm",
      tier: "professional",
      environment: "test",
      razorpayPlanId: PLAN,
      amountPaise: 599900,
      gstin: GSTIN,
      billingCompany: "Asha Traders",
      accessActive: false,
    });
    expect(res.body.checkout).toMatchObject({ key: ENV.RAZORPAY_KEY_ID, subscription_id: "sub_NEW1" });
    expect(JSON.stringify(res.body)).not.toContain(ENV.RAZORPAY_TEST_KEY_SECRET);
    expect(JSON.stringify(res.body)).not.toContain(ENV.RAZORPAY_KEY_SECRET);
  });

  test("creates a ₹10 Combo test subscription without replacing live pricing", async () => {
    const plan = "plan_UF4jxyHKPxk7a6";
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    const fetch = mockFetch(
      { id: plan, period: "monthly", item: { amount: 1000, currency: "INR" } },
      { id: "sub_COMBO1", status: "created", plan_id: plan }
    );
    let saved;
    jest.spyOn(Subscription, "create").mockImplementation(async (d) => (saved = d) && localSub({ ...d, product: "combo", tier: "professional", amountPaise: d.amountPaise }));

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "professional",
      gstin: GSTIN,
      company: "Combo Test Company",
    });

    expect(res.status).toBe(201);
    expect(saved).toMatchObject({
      product: "combo",
      tier: "professional",
      environment: "test",
      razorpayPlanId: plan,
      amountPaise: 1000,
      gstin: GSTIN,
      accessActive: false,
    });
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(
      `Basic ${Buffer.from(`${ENV.RAZORPAY_TEST_KEY_ID}:${ENV.RAZORPAY_TEST_KEY_SECRET}`).toString("base64")}`
    );
    expect(BILLING_PRODUCTS.combo.plans.professional.amountPaise).toBe(1399900);
  });

  test("creates a Combo Starter local mock record without calling Razorpay", async () => {
    process.env.BACKEND_LOCAL_TEST = "true";
    process.env.BACKEND_ENV_FILE = LOCAL_TEST_ENV_FILE;
    process.env.NODE_ENV = "development";
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    let saved;
    jest.spyOn(Subscription, "create").mockImplementation(async (data) => {
      saved = data;
      return localSub(data);
    });
    const fetch = jest.spyOn(globalThis, "fetch");

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "starter",
      gstin: GSTIN,
      company: "Local Mock Company",
      amountPaise: 1,
      razorpayPlanId: "plan_CLIENTSUPPLIED",
      testMode: false,
    });

    expect(res.status).toBe(201);
    expect(fetch).not.toHaveBeenCalled();
    expect(saved).toMatchObject({
      product: "combo",
      tier: "starter",
      environment: "test",
      razorpayPlanId: "plan_LOCALCOMBOSTARTER",
      amountPaise: 699900,
      status: "created",
      accessActive: false,
      localTest: true,
    });
    expect(saved.razorpaySubscriptionId).toMatch(/^local_sub_[a-f0-9]{24}$/);
    expect(res.body).toMatchObject({
      success: true,
      checkout: { localTest: true, subscription_id: saved.razorpaySubscriptionId },
      subscription: { product: "combo", plan: "starter", amountPaise: 699900, localTest: true },
    });
    expect(res.body.checkout.key).toBeUndefined();
    expect(BILLING_PRODUCTS.combo.plans.starter.amountPaise).toBe(699900);
  });

  test("rejects a local-test marker outside the dedicated local-test environment", async () => {
    process.env.BACKEND_LOCAL_TEST = "true";
    process.env.BACKEND_ENV_FILE = ".env";
    process.env.NODE_ENV = "development";
    const fetch = jest.spyOn(globalThis, "fetch");
    const create = jest.spyOn(Subscription, "create");

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "starter",
      gstin: GSTIN,
      company: "Invalid Local Runtime",
    });

    expect(res.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  test("does not mock other plans in the dedicated local-test environment", async () => {
    process.env.BACKEND_LOCAL_TEST = "true";
    process.env.BACKEND_ENV_FILE = LOCAL_TEST_ENV_FILE;
    process.env.NODE_ENV = "development";
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    const fetch = mockFetch(
      { id: ENV.RAZORPAY_PLAN_COMBO_PROFESSIONAL_TEST, period: "monthly", item: { amount: 1000, currency: "INR" } },
      { id: "sub_LOCALOTHER1", status: "created", plan_id: ENV.RAZORPAY_PLAN_COMBO_PROFESSIONAL_TEST }
    );
    jest.spyOn(Subscription, "create").mockImplementation(async (data) => localSub(data));

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "professional",
      gstin: GSTIN,
      company: "Non-Mock Plan",
    });

    expect(res.status).toBe(201);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(res.body.checkout.localTest).toBeUndefined();
  });

  test("blocks Combo checkout in live mode until explicit production approval", async () => {
    process.env.COMBO_TEST_MODE = "false";
    process.env.RAZORPAY_KEY_ID = "rzp_live_FAKEKEY";
    process.env.RAZORPAY_KEY_SECRET = "fake-live-secret";
    delete process.env.COMBO_PRODUCTION_ENABLED;
    const fetch = jest.spyOn(globalThis, "fetch");
    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "starter",
      gstin: GSTIN,
      company: "Production Blocked",
    });
    expect(res.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("allows only the configured customer to use the temporary live Combo Starter plan", async () => {
    configureLiveComboStarterTest();
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    const fetch = mockFetch(
      { id: "plan_LIVETEN", period: "monthly", item: { amount: 1000, currency: "INR" } },
      { id: "sub_LIVETEST1", status: "created", plan_id: "plan_LIVETEN" }
    );
    let saved;
    jest.spyOn(Subscription, "create").mockImplementation(async (data) => {
      saved = data;
      return localSub({ ...data, product: "combo", tier: "starter" });
    });

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "starter",
      gstin: GSTIN,
      company: "Authorized Test Company",
      amountPaise: 1,
      testMode: false,
    });

    expect(res.status).toBe(201);
    expect(saved).toMatchObject({
      product: "combo",
      tier: "starter",
      environment: "live",
      razorpayPlanId: "plan_LIVETEN",
      amountPaise: 1000,
    });
    expect(res.body.subscription.amountPaise).toBe(1000);
    expect(res.body.checkout).toMatchObject({
      key: "rzp_live_FAKEKEY000",
      subscription_id: "sub_LIVETEST1",
    });
    expect(JSON.parse(fetch.mock.calls[1][1].body).plan_id).toBe("plan_LIVETEN");
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(
      `Basic ${Buffer.from("rzp_live_FAKEKEY000:fake-live-key-secret").toString("base64")}`
    );
    expect(BILLING_PRODUCTS.combo.plans.starter.amountPaise).toBe(699900);
  });

  test("does not allow another customer to use the temporary live Combo Starter plan", async () => {
    const otherCustomerId = new mongoose.Types.ObjectId().toString();
    configureLiveComboStarterTest(otherCustomerId);
    process.env.COMBO_TEST_MODE = "false";
    const fetch = jest.spyOn(globalThis, "fetch");
    const create = jest.spyOn(Subscription, "create");

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "starter",
      gstin: GSTIN,
      company: "Unauthorized Test Company",
    });

    expect(res.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  test("does not apply the temporary plan to another Combo tier", async () => {
    configureLiveComboStarterTest();
    process.env.COMBO_TEST_MODE = "false";
    const fetch = jest.spyOn(globalThis, "fetch");

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "professional",
      gstin: GSTIN,
      company: "Wrong Tier Test",
    });

    expect(res.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("creates the temporary subscription with exactly one billing cycle", async () => {
    configureLiveComboStarterTest();
    process.env.RAZORPAY_SUBSCRIPTION_TOTAL_COUNT = "24";
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    const fetch = mockFetch(
      { id: "plan_LIVETEN", period: "monthly", item: { amount: 1000, currency: "INR" } },
      { id: "sub_LIVETEST2", status: "created", plan_id: "plan_LIVETEN" }
    );
    jest.spyOn(Subscription, "create").mockImplementation(async (data) =>
      localSub({ ...data, product: "combo", tier: "starter" })
    );

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "starter",
      gstin: GSTIN,
      company: "One Cycle Test",
    });

    expect(res.status).toBe(201);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
      plan_id: "plan_LIVETEN",
      total_count: 1,
    });
  });

  test("does not use the temporary live exception in local-test mode", async () => {
    configureLiveComboStarterTest();
    process.env.BACKEND_LOCAL_TEST = "true";
    process.env.BACKEND_ENV_FILE = LOCAL_TEST_ENV_FILE;
    process.env.NODE_ENV = "development";
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    const fetch = jest.spyOn(globalThis, "fetch");
    let saved;
    jest.spyOn(Subscription, "create").mockImplementation(async (data) => {
      saved = data;
      return localSub({ ...data, product: "combo", tier: "starter" });
    });

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "starter",
      gstin: GSTIN,
      company: "Local Safety Test",
    });

    expect(res.status).toBe(201);
    expect(fetch).not.toHaveBeenCalled();
    expect(saved).toMatchObject({
      environment: "test",
      razorpayPlanId: "plan_LOCALCOMBOSTARTER",
      amountPaise: 699900,
      localTest: true,
    });
  });

  test("keeps normal live Combo Starter checkout at ₹6,999", async () => {
    configureLiveComboStarterTest(new mongoose.Types.ObjectId().toString());
    process.env.COMBO_TEST_MODE = "false";
    process.env.COMBO_PRODUCTION_ENABLED = "true";
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    const fetch = mockFetch(
      { id: "plan_LIVE6999", period: "monthly", item: { amount: 699900, currency: "INR" } },
      { id: "sub_LIVE6999", status: "created", plan_id: "plan_LIVE6999" }
    );
    let saved;
    jest.spyOn(Subscription, "create").mockImplementation(async (data) => {
      saved = data;
      return localSub({ ...data, product: "combo", tier: "starter" });
    });

    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send({
      product: "combo",
      plan: "starter",
      gstin: GSTIN,
      company: "Regular Live Customer",
      amountPaise: 1000,
      testMode: true,
    });

    expect(res.status).toBe(201);
    expect(saved).toMatchObject({
      environment: "live",
      razorpayPlanId: "plan_LIVE6999",
      amountPaise: 699900,
    });
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
      plan_id: "plan_LIVE6999",
      total_count: 120,
    });
    expect(BILLING_PRODUCTS.combo.plans.starter.amountPaise).toBe(699900);
  });

  test("resumes an existing unpaid checkout instead of creating a duplicate", async () => {
    const unpaid = localSub({ status: "created" });
    jest.spyOn(Subscription, "findOne").mockResolvedValueOnce(null).mockResolvedValueOnce(unpaid);
    jest.spyOn(unpaid, "save").mockResolvedValue(unpaid);
    const fetch = jest.spyOn(globalThis, "fetch");
    const create = jest.spyOn(Subscription, "create");
    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send(REQUEST);
    expect(res.status).toBe(200);
    expect(res.body.checkout.subscription_id).toBe("sub_ABC123");
    expect(fetch).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  test("rate-limits repeated checkout attempts from one client", async () => {
    let last;
    for (let i = 0; i < 21; i++) {
      last = await request(app).post("/api/payments/subscriptions").set(auth("10.99.99.99")).send({ ...REQUEST, plan: "x" });
    }
    expect(last.status).toBe(429);
  });

  test("returns 409 if the customer already has active access to the product", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({ status: "active", accessActive: true }));
    const res = await request(app).post("/api/payments/subscriptions").set(auth()).send(REQUEST);
    expect(res.status).toBe(409);
  });
});

describe("POST /api/payments/verify", () => {
  const body = (sig) => ({ razorpay_payment_id: "pay_P1", razorpay_subscription_id: "sub_ABC123", razorpay_signature: sig });
  const goodSig = () => hmac(ENV.RAZORPAY_TEST_KEY_SECRET, "pay_P1|sub_ABC123");

  test("rejects a bad signature without activating", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub());
    const update = jest.spyOn(Subscription, "findOneAndUpdate");
    const res = await request(app).post("/api/payments/verify").set(auth()).send(body("0".repeat(64)));
    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  test("only looks up subscriptions owned by the caller", async () => {
    const findOne = jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    const res = await request(app).post("/api/payments/verify").set(auth()).send(body(goodSig()));
    expect(res.status).toBe(404);
    expect(findOne.mock.calls[0][0]).toEqual({ razorpaySubscriptionId: "sub_ABC123", customer: customer._id });
  });

  test("refuses to verify a local mock subscription without contacting Razorpay", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({ localTest: true }));
    const fetch = jest.spyOn(globalThis, "fetch");
    const update = jest.spyOn(Subscription, "findOneAndUpdate");

    const res = await request(app)
      .post("/api/payments/verify")
      .set(auth())
      .send(body(goodSig()));

    expect(res.status).toBe(409);
    expect(fetch).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  test("ignores client-supplied status and activates only when Razorpay reports active", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub());
    mockFetch({ id: "sub_ABC123", plan_id: PLAN, status: "authenticated" });
    const update = jest.spyOn(Subscription, "findOneAndUpdate").mockReturnValue(lean({ accessActive: false }));
    const res = await request(app)
      .post("/api/payments/verify")
      .set(auth())
      .send({ ...body(goodSig()), status: "active", accessActive: true });
    expect(res.status).toBe(200);
    expect(update.mock.calls[0][1].$set).toMatchObject({ status: "authenticated", accessActive: false });
  });

  test("activates after a valid signature and Razorpay-confirmed active status", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub());
    mockFetch({ id: "sub_ABC123", plan_id: PLAN, status: "active" });
    const update = jest.spyOn(Subscription, "findOneAndUpdate").mockReturnValue(lean({ accessActive: true }));
    const res = await request(app).post("/api/payments/verify").set(auth()).send(body(goodSig()));
    expect(res.status).toBe(200);
    expect(update.mock.calls[0][0]).toMatchObject({ customer: customer._id });
    expect(update.mock.calls[0][1].$set).toMatchObject({ status: "active", accessActive: true, lastPaymentId: "pay_P1" });
  });

  test("verifies the temporary live Combo Starter subscription with the live key in Combo test mode", async () => {
    configureLiveComboStarterTest();
    const sub = localSub({
      product: "combo",
      tier: "starter",
      environment: "live",
      razorpayPlanId: "plan_LIVETEN",
      amountPaise: 1000,
    });
    jest.spyOn(Subscription, "findOne").mockResolvedValue(sub);
    const fetch = mockFetch({ id: "sub_ABC123", plan_id: "plan_LIVETEN", status: "active" });
    const update = jest.spyOn(Subscription, "findOneAndUpdate").mockReturnValue(
      lean({
        ...sub.toObject(),
        status: "active",
        accessActive: true,
        environment: "live",
        product: "combo",
        tier: "starter",
        razorpayPlanId: "plan_LIVETEN",
      })
    );

    const res = await request(app)
      .post("/api/payments/verify")
      .set(auth())
      .send(body(hmac("fake-live-key-secret", "pay_P1|sub_ABC123")));

    expect(res.status).toBe(200);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(
      `Basic ${Buffer.from("rzp_live_FAKEKEY000:fake-live-key-secret").toString("base64")}`
    );
    expect(update.mock.calls[0][1].$set).toMatchObject({
      status: "active",
      accessActive: true,
      lastPaymentId: "pay_P1",
    });
  });
});

describe("GET /api/payments/subscriptions", () => {
  test("lists only the caller's subscriptions; product URL only with verified access", async () => {
    const rows = [
      { product: "crm", tier: "professional", status: "active", accessActive: true, environment: "test" },
      { product: "erp", tier: "starter", status: "pending", accessActive: false, environment: "test" },
    ];
    const forCustomer = jest.spyOn(Subscription, "forCustomer").mockReturnValue({
      select: () => ({ sort: () => lean(rows) }),
    });
    const res = await request(app).get("/api/payments/subscriptions").set(auth());
    expect(res.status).toBe(200);
    expect(forCustomer).toHaveBeenCalledWith(customer._id);
    expect(res.body.subscriptions[0]).toMatchObject({ planName: "CRM Professional", accessUrl: expect.stringMatching(/^https:/), canRetry: false });
    expect(res.body.subscriptions[1]).toMatchObject({ planName: "ERP Starter", accessUrl: null, canRetry: true });
  });

  test("status lookup is scoped to the caller", async () => {
    const id = new mongoose.Types.ObjectId();
    const findOne = jest.spyOn(Subscription, "findOne").mockReturnValue({ select: () => lean(null) });
    const res = await request(app).get(`/api/payments/subscriptions/${id}`).set(auth());
    expect(res.status).toBe(404);
    expect(findOne).toHaveBeenCalledWith({ _id: String(id), customer: customer._id });
  });

  test("local mock subscriptions have no access URL and cannot be retried", async () => {
    jest.spyOn(Subscription, "forCustomer").mockReturnValue({
      select: () => ({
        sort: () =>
          lean([{
            product: "combo",
            tier: "starter",
            status: "created",
            accessActive: false,
            environment: "test",
            localTest: true,
          }]),
      }),
    });

    const res = await request(app).get("/api/payments/subscriptions").set(auth());

    expect(res.body.subscriptions[0]).toMatchObject({
      localTest: true,
      accessActive: false,
      accessUrl: null,
      canRetry: false,
    });
  });
});

describe("POST /api/payments/subscriptions/:id/retry", () => {
  const id = String(new mongoose.Types.ObjectId());
  const retry = () => request(app).post(`/api/payments/subscriptions/${id}/retry`).set(auth());
  const syncTo = (status, extra = {}) => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({ status: "created" }));
    mockFetch({ id: "sub_ABC123", plan_id: PLAN, status, ...extra });
    return jest
      .spyOn(Subscription, "findOneAndUpdate")
      .mockImplementation((filter, update) => lean({ product: "crm", tier: "professional", environment: "test", ...update.$set }));
  };

  test("is scoped to the caller's subscription", async () => {
    const findOne = jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    expect((await retry()).status).toBe(404);
    expect(findOne).toHaveBeenCalledWith({ _id: id, customer: customer._id });
  });

  test("refuses to retry a local mock subscription without contacting Razorpay", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({ localTest: true }));
    const fetch = jest.spyOn(globalThis, "fetch");

    const res = await retry();

    expect(res.status).toBe(409);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("reopens checkout for an unpaid subscription", async () => {
    syncTo("created");
    const res = await retry();
    expect(res.body).toMatchObject({ next: "checkout", checkout: { subscription_id: "sub_ABC123" } });
  });

  test("returns the Razorpay payment link for a pending/halted charge without granting access", async () => {
    const update = syncTo("halted", { short_url: "https://rzp.io/i/abc" });
    const res = await retry();
    expect(res.body).toMatchObject({ next: "payment_link", paymentLink: "https://rzp.io/i/abc" });
    expect(update.mock.calls[0][1].$set.accessActive).toBe(false);
  });

  test("grants access only when Razorpay reports active", async () => {
    syncTo("active");
    const res = await retry();
    expect(res.body).toMatchObject({ next: "active", subscription: { accessActive: true } });
  });

  test("does not reopen checkout when Razorpay already has the payment (no double charge)", async () => {
    // Local record still says "created" (e.g. verify call failed), but Razorpay has authorised the payment.
    const update = syncTo("authenticated");
    const res = await retry();
    expect(res.body).toMatchObject({ next: "awaiting_confirmation", subscription: { accessActive: false, accessUrl: null } });
    expect(res.body.checkout).toBeUndefined();
    expect(update.mock.calls[0][1].$set).toMatchObject({ status: "authenticated", accessActive: false });
  });

  test("refuses to retry a cancelled subscription", async () => {
    syncTo("cancelled");
    expect((await retry()).status).toBe(409);
  });
});

describe("GSTIN validation", () => {
  test("checks format and check digit", () => {
    expect(isValidGstin(GSTIN)).toBe(true);
    expect(isValidGstin(" 27aapfu0939f1zv ")).toBe(true);
    for (const bad of ["27AAPFU0939F1ZA", "27AAPFU0939F1Z", "", null, { $ne: "" }]) expect(isValidGstin(bad)).toBe(false);
  });

  test("frontend and backend validators agree, so the form never accepts a GSTIN the server rejects", () => {
    const samples = [GSTIN, "27aapfu0939f1zv", " 27AAPFU 0939F1ZV ", "27AAPFU0939F1ZA", "29AABCT1332L1ZU", "27AAPFU0939F0ZV",
      "27AAPFU0939F1YV", "", null, 123, { $ne: "" }];
    // plus every possible check character for one prefix
    for (const c of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") samples.push(`27AAPFU0939F1Z${c}`);
    for (const g of samples) expect(frontendIsValidGstin(g)).toBe(isValidGstin(g));
  });
});

describe("product catalog", () => {
  test("CRM, ERP and Combo are enabled for test configuration; Growth and Enterprise are not purchasable", () => {
    const enabled = Object.entries(BILLING_PRODUCTS).filter(([, p]) => p.enabled).map(([k]) => k);
    expect(enabled).toEqual(["crm", "erp", "combo"]);
    for (const p of Object.values(BILLING_PRODUCTS)) expect(p.plans).not.toHaveProperty("enterprise");
  });

  test("Combo tiers resolve to their exact dedicated test Plan IDs", () => {
    expect(getPlanId("combo", "starter", "test")).toBe("plan_UF4I2GTY2DuUbI");
    expect(getPlanId("combo", "professional", "test")).toBe("plan_UF4jxyHKPxk7a6");
    expect(getPlanId("combo", "business", "test")).toBe("plan_UF4kjfAPOTx6Ld");
  });

  test("Combo Test Mode selects test credentials without changing standalone billing credentials", async () => {
    const { getRazorpayConfig } = await import("../routes/payments.js");
    expect(getRazorpayConfig("combo")).toMatchObject({
      keyId: ENV.RAZORPAY_TEST_KEY_ID,
      environment: "test",
    });
    expect(getRazorpayConfig("crm")).toMatchObject({
      keyId: ENV.RAZORPAY_KEY_ID,
      environment: "test",
    });
  });
});

describe("post-payment redirect URL", () => {
  afterEach(() => {
    for (const k of ["PRODUCT_LOGIN_URL_CRM", "PRODUCT_URL_CRM", "PRODUCT_URL_ERP", "PRODUCT_LOGIN_URL_ERP"]) delete process.env[k];
  });

  test("each product uses its own configured URL", () => {
    expect(getProductUrl("crm")).toBe("https://readytech-crm.vercel.app/");
    expect(getProductUrl("erp")).toBe("https://readytech-erp.vercel.app/");
    expect(getProductUrl("combo")).toBe("https://crmreadytechsolutions.in/");
    expect(getProductUrl("growth")).toBe("https://readytech-growth-suit.vercel.app/");
  });

  test("PRODUCT_LOGIN_URL_<PRODUCT> overrides the product URL", () => {
    process.env.PRODUCT_LOGIN_URL_ERP = "https://erp.example.test/login";
    expect(getProductUrl("erp")).toBe("https://erp.example.test/login");
  });

  test("only https URLs are ever returned for redirect", () => {
    for (const bad of ["javascript:alert(1)", "http://crm.example.test", "not a url", "//evil.test"]) {
      process.env.PRODUCT_LOGIN_URL_CRM = bad;
      process.env.PRODUCT_URL_CRM = bad;
      expect(getProductUrl("crm")).toBeNull();
    }
    expect(getProductUrl("__proto__")).toBeNull();
  });

  test("verify response carries the login URL only when Razorpay confirms active", async () => {
    for (const [status, expected] of [["active", "https://readytech-crm.vercel.app/"], ["authenticated", null]]) {
      jest.restoreAllMocks();
      jest.spyOn(Customer, "findById").mockResolvedValue(customer);
      jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub());
      mockFetch({ id: "sub_ABC123", plan_id: PLAN, status });
      jest
        .spyOn(Subscription, "findOneAndUpdate")
        .mockImplementation((f, u) => lean({ product: "crm", tier: "professional", environment: "test", ...u.$set }));
      const res = await request(app)
        .post("/api/payments/verify")
        .set(auth())
        .send({
          razorpay_payment_id: "pay_P1",
          razorpay_subscription_id: "sub_ABC123",
          razorpay_signature: hmac(ENV.RAZORPAY_TEST_KEY_SECRET, "pay_P1|sub_ABC123"),
        });
      expect(res.body.subscription.accessUrl).toBe(expected);
    }
  });
});

describe("access states", () => {
  const sub = (o = {}) => ({ product: "crm", tier: "professional", status: "active", accessActive: true, environment: "test", ...o });
  const DAY = 24 * 60 * 60 * 1000;
  const cases = [
    ["active", sub(), true],
    ["local mock record with active-shaped data", sub({ localTest: true }), false],
    ["active within paid period", sub({ currentEnd: new Date(Date.now() + 5 * DAY) }), true],
    ["failed charge (pending)", sub({ status: "pending", accessActive: false }), false],
    ["failed charge (halted)", sub({ status: "halted", accessActive: false }), false],
    ["unpaid (created)", sub({ status: "created", accessActive: false }), false],
    ["pending confirmation (authenticated)", sub({ status: "authenticated", accessActive: false }), false],
    ["cancelled", sub({ status: "cancelled", accessActive: false }), false],
    ["expired", sub({ status: "expired", accessActive: false }), false],
    ["completed", sub({ status: "completed", accessActive: false }), false],
    ["paused", sub({ status: "paused", accessActive: false }), false],
    ["status cancelled but stale accessActive flag", sub({ status: "cancelled" }), false],
    ["paid period ended, renewal never confirmed", sub({ currentEnd: new Date(Date.now() - 2 * DAY) }), false],
    ["test-mode subscription on a live server", sub({ environment: "live" }), false],
  ];

  test.each(cases)("%s", (_, s, expected) => {
    expect(hasActiveAccess(s)).toBe(expected);
  });

  test("dashboard exposes the product URL only for active access", async () => {
    const rows = cases.map(([, s]) => s);
    jest.spyOn(Subscription, "forCustomer").mockReturnValue({ select: () => ({ sort: () => lean(rows) }) });
    const res = await request(app).get("/api/payments/subscriptions").set(auth());
    res.body.subscriptions.forEach((view, i) => {
      expect(view.accessActive).toBe(cases[i][2]);
      expect(view.accessUrl).toBe(cases[i][2] ? "https://readytech-crm.vercel.app/" : null);
    });
  });

  test("no access at all when Razorpay is not configured (fail closed)", () => {
    delete process.env.RAZORPAY_TEST_KEY_ID;
    delete process.env.RAZORPAY_TEST_KEY_SECRET;
    expect(hasActiveAccess(sub({ product: "combo" }))).toBe(false);
  });
});

describe("GET /api/payments/entitlements/:product (product backends)", () => {
  const KEY = "crm-entitlement-key-for-tests-0000000000";
  const check = (product, key, email = "asha@example.com") =>
    request(app).get(`/api/payments/entitlements/${product}`).query({ email }).set("X-Entitlement-Key", key);
  beforeEach(() => {
    process.env.ENTITLEMENT_KEY_CRM = KEY;
  });
  afterEach(() => delete process.env.ENTITLEMENT_KEY_CRM);

  test("rejects missing/wrong keys and other products' keys", async () => {
    const find = jest.spyOn(Customer, "findOne");
    expect((await check("crm", "wrong")).status).toBe(401);
    expect((await check("crm", "")).status).toBe(401);
    expect((await check("erp", KEY)).status).toBe(503); // ERP key not configured; CRM key is not accepted
    expect((await check("combo", KEY)).status).toBe(503); // enabled product, entitlement key not configured
    expect(find).not.toHaveBeenCalled();
  });

  test("reports active only for a verified active subscription of that product", async () => {
    jest.spyOn(Customer, "findOne").mockResolvedValue(customer);
    const forCustomer = jest.spyOn(Subscription, "forCustomer");
    for (const [status, accessActive, expected] of [["active", true, true], ["cancelled", false, false], ["pending", false, false]]) {
      forCustomer.mockReturnValueOnce({
        select: () => lean([{ product: "crm", tier: "starter", status, accessActive, environment: "test" }]),
      });
      const res = await check("crm", KEY);
      expect(res.status).toBe(200);
      expect(res.body.active).toBe(expected);
    }
    expect(forCustomer).toHaveBeenCalledWith(customer._id, { product: "crm" });
  });

  test("unknown customer has no access", async () => {
    jest.spyOn(Customer, "findOne").mockResolvedValue(null);
    const res = await check("crm", KEY, "nobody@example.com");
    expect(res.body).toMatchObject({ active: false, plan: null });
  });
});

describe("POST /api/payments/webhook", () => {
  const event = (name, status, extra = {}) => ({
    event: name,
    created_at: 1700000000,
    payload: { subscription: { entity: { id: "sub_ABC123", plan_id: PLAN, status } }, ...extra },
  });
  const send = (payload, { eventId = "evt_1", secret, sig } = {}) => {
    const raw = JSON.stringify(payload);
    const signingSecret = secret || (
      process.env.RAZORPAY_WEBHOOK_ENVIRONMENT === "test"
        ? ENV.RAZORPAY_TEST_WEBHOOK_SECRET
        : ENV.RAZORPAY_WEBHOOK_SECRET
    );
    return request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-event-id", eventId)
      .set("x-razorpay-signature", sig ?? hmac(signingSecret, raw))
      .send(raw);
  };

  test("rejects invalid or missing signatures before storing anything", async () => {
    const create = jest.spyOn(PaymentEvent, "create");
    expect((await send(event("subscription.activated", "active"), { secret: "wrong" })).status).toBe(400);
    expect((await send(event("subscription.activated", "active"), { sig: "" })).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  test("ignores verified webhooks for local mock subscriptions", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({ localTest: true }));
    const createEvent = jest.spyOn(PaymentEvent, "create");
    const updateSubscription = jest.spyOn(Subscription, "updateOne");

    const res = await send(event("subscription.activated", "active"), { eventId: "evt_local_mock" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, ignored: true });
    expect(createEvent).not.toHaveBeenCalled();
    expect(updateSubscription).not.toHaveBeenCalled();
  });

  test("returns 503 when the webhook secret is not configured", async () => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    process.env.RAZORPAY_WEBHOOK_ENVIRONMENT = "live";
    expect((await send(event("subscription.activated", "active"))).status).toBe(503);
  });

  test("accepts test webhooks only with the dedicated test secret", async () => {
    jest.spyOn(PaymentEvent, "create").mockResolvedValue({});
    jest.spyOn(PaymentEvent, "updateOne").mockResolvedValue({});
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({
      product: "combo",
      environment: "test",
      razorpayPlanId: "plan_UF4jxyHKPxk7a6",
    }));
    const update = jest.spyOn(Subscription, "updateOne").mockResolvedValue({ matchedCount: 1 });
    const testEvent = event("subscription.activated", "active", {});
    testEvent.payload.subscription.entity.plan_id = "plan_UF4jxyHKPxk7a6";

    const accepted = await send(testEvent, { eventId: "evt_test_secret" });
    expect(accepted.status).toBe(200);
    expect(update).toHaveBeenCalled();

    const rejected = await send(testEvent, {
      eventId: "evt_wrong_live_secret",
      secret: ENV.RAZORPAY_WEBHOOK_SECRET,
    });
    expect(rejected.status).toBe(400);
  });

  test("accepts live webhooks only with the dedicated live secret", async () => {
    process.env.RAZORPAY_WEBHOOK_ENVIRONMENT = "live";
    jest.spyOn(PaymentEvent, "create").mockResolvedValue({});
    jest.spyOn(PaymentEvent, "updateOne").mockResolvedValue({});
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({ environment: "live" }));
    const update = jest.spyOn(Subscription, "updateOne").mockResolvedValue({ matchedCount: 1 });

    const res = await send(event("subscription.activated", "active"), { eventId: "evt_live_secret" });
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalled();

    const wrongSecret = await send(event("subscription.activated", "active"), {
      eventId: "evt_wrong_test_secret",
      secret: ENV.RAZORPAY_TEST_WEBHOOK_SECRET,
    });
    expect(wrongSecret.status).toBe(400);
  });

  test("fails closed when the test webhook secret is missing", async () => {
    delete process.env.RAZORPAY_TEST_WEBHOOK_SECRET;
    const create = jest.spyOn(PaymentEvent, "create");
    const res = await send(event("subscription.activated", "active"));
    expect(res.status).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });

  test("fails closed when webhook environment is not explicitly configured", async () => {
    delete process.env.RAZORPAY_WEBHOOK_ENVIRONMENT;
    const create = jest.spyOn(PaymentEvent, "create");
    const res = await send(event("subscription.activated", "active"));
    expect(res.status).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });

  test.each([
    ["test", "live"],
    ["live", "test"],
  ])("%s webhook cannot update a %s subscription", async (webhookEnvironment, subscriptionEnvironment) => {
    process.env.RAZORPAY_WEBHOOK_ENVIRONMENT = webhookEnvironment;
    const createEvent = jest.spyOn(PaymentEvent, "create");
    const eventLogUpdate = jest.spyOn(PaymentEvent, "updateOne");
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({ environment: subscriptionEnvironment }));
    const update = jest.spyOn(Subscription, "updateOne");

    const res = await send(event("subscription.activated", "active"), { eventId: `evt_${webhookEnvironment}_${subscriptionEnvironment}` });
    expect(res.status).toBe(200);
    expect(createEvent).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(eventLogUpdate).not.toHaveBeenCalled();
  });

  test("unknown subscription webhook cannot grant access", async () => {
    const createEvent = jest.spyOn(PaymentEvent, "create");
    const eventLogUpdate = jest.spyOn(PaymentEvent, "updateOne");
    jest.spyOn(Subscription, "findOne").mockResolvedValue(null);
    const update = jest.spyOn(Subscription, "updateOne");

    const res = await send(event("subscription.activated", "active"), { eventId: "evt_unknown_subscription" });
    expect(res.status).toBe(200);
    expect(createEvent).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(eventLogUpdate).not.toHaveBeenCalled();
  });

  test("activates on a verified subscription.activated event", async () => {
    jest.spyOn(PaymentEvent, "create").mockResolvedValue({});
    const logUpdate = jest.spyOn(PaymentEvent, "updateOne").mockResolvedValue({});
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub());
    const update = jest.spyOn(Subscription, "updateOne").mockResolvedValue({ matchedCount: 1 });

    const res = await send(event("subscription.activated", "active"));
    expect(res.status).toBe(200);
    expect(update.mock.calls[0][1].$set).toMatchObject({ status: "active", accessActive: true, lastEventId: "evt_1" });
    expect(logUpdate.mock.calls[0][1].$set.status).toBe("processed");
  });

  test("does not activate when the charged amount differs from server pricing", async () => {
    jest.spyOn(PaymentEvent, "create").mockResolvedValue({});
    const logUpdate = jest.spyOn(PaymentEvent, "updateOne").mockResolvedValue({});
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub());
    const update = jest.spyOn(Subscription, "updateOne");
    const payment = { entity: { id: "pay_X", amount: 100, currency: "INR", status: "captured" } };

    const res = await send(event("subscription.charged", "active", { payment }));
    expect(res.status).toBe(200);
    expect(update).not.toHaveBeenCalled();
    expect(logUpdate.mock.calls[0][1].$set.status).toBe("failed");
  });

  test("does not activate a subscription whose plan does not match", async () => {
    jest.spyOn(PaymentEvent, "create").mockResolvedValue({});
    jest.spyOn(PaymentEvent, "updateOne").mockResolvedValue({});
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({ razorpayPlanId: "plan_OTHER" }));
    const update = jest.spyOn(Subscription, "updateOne");
    await send(event("subscription.activated", "active"));
    expect(update).not.toHaveBeenCalled();
  });

  test("acknowledges replayed events without reprocessing them", async () => {
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub());
    jest.spyOn(PaymentEvent, "create").mockRejectedValue(Object.assign(new Error("dup"), { code: 11000 }));
    jest.spyOn(PaymentEvent, "findOneAndUpdate").mockResolvedValue(null); // already processed
    const findSub = jest.spyOn(Subscription, "findOne");
    const update = jest.spyOn(Subscription, "updateOne");

    const res = await send(event("subscription.activated", "active"));
    expect(res.status).toBe(200);
    expect(res.body.duplicate).toBe(true);
    expect(findSub).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
  });

  test("does not let a late authenticated event downgrade an active subscription", async () => {
    jest.spyOn(PaymentEvent, "create").mockResolvedValue({});
    const logUpdate = jest.spyOn(PaymentEvent, "updateOne").mockResolvedValue({});
    jest.spyOn(Subscription, "findOne").mockResolvedValue(localSub({ status: "active" }));
    const update = jest.spyOn(Subscription, "updateOne").mockResolvedValue({ matchedCount: 0 });

    await send(event("subscription.authenticated", "authenticated"));
    expect(update.mock.calls[0][0].status).toEqual({ $in: ["created", "authenticated"] });
    expect(logUpdate.mock.calls[0][1].$set.status).toBe("ignored");
  });

  test("records a processing failure as retryable and returns 500", async () => {
    const createEvent = jest.spyOn(PaymentEvent, "create");
    jest.spyOn(Subscription, "findOne").mockRejectedValue(new Error("db down"));
    const res = await send(event("subscription.activated", "active"));
    expect(res.status).toBe(500);
    expect(createEvent).not.toHaveBeenCalled();
  });
});

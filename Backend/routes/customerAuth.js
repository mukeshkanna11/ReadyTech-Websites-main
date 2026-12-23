// routes/customerAuth.js — SaaS customer registration / login.
// Staff auth lives in routes/auth.js and is not affected by this file.
import express from "express";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import validator from "validator";
import Customer from "../models/Customer.js";
import CustomerEmailOtp from "../models/CustomerEmailOtp.js";
import { sendCustomerOtp } from "../utils/sendCustomerOtp.js";
import { getCustomerJwtSecret, requireCustomer, signCustomerToken } from "../middleware/customerAuth.js";

const router = express.Router();

const BCRYPT_ROUNDS = 12;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72; // bcrypt ignores anything beyond 72 bytes
const INVALID_LOGIN = "Invalid email or password.";

// Compared against when the email is unknown, so response time doesn't reveal which emails exist
const DUMMY_HASH = bcrypt.hashSync("readytech-timing-equaliser", BCRYPT_ROUNDS);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, msg: "Too many attempts. Please try again later." },
});

const ensureConfigured = (req, res, next) =>
  getCustomerJwtSecret()
    ? next()
    : res.status(503).json({ success: false, msg: "Customer accounts are not available right now." });

// Only accept plain strings (blocks objects such as {"$gt": ""})
const str = (value) => (typeof value === "string" ? value.trim() : "");
const rawPassword = (value) => (typeof value === "string" ? value : "");
const isPlaceholder = (value) => /placeholder|replace_with/i.test(value);

/**
 * @route   POST /api/customer-auth/register
 * @desc    Create a SaaS customer account
 */

const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, msg: "Too many OTP requests. Try again later." },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, msg: "Too many verification attempts. Try again later." },
});

const getOtpSecret = () => {
  const secret = process.env.CUSTOMER_OTP_SECRET;
  return secret && secret.length >= 32 ? secret : null;
};

const hashOtp = (email, code) =>
  crypto.createHmac("sha256", getOtpSecret()).update(`${email}:${code}`).digest("hex");

/**
 * @route POST /api/customer-auth/request-otp
 * Send a one-time email verification code.
 */
router.post("/request-otp", otpRequestLimiter, ensureConfigured, async (req, res) => {
  const name = str(req.body?.name);
  const email = str(req.body?.email).toLowerCase();
  const phone = str(req.body?.phone);
  const company = str(req.body?.company);
  const isLocalTest = process.env.BACKEND_LOCAL_TEST === "true";

  if (!name || name.length > 100) {
    return res.status(400).json({ success: false, msg: "Please enter your name." });
  }
  if (!validator.isEmail(email) || email.length > 254) {
    return res.status(400).json({ success: false, msg: "Please enter a valid email address." });
  }
  if (phone && (phone.length > 20 || !validator.isMobilePhone(phone, "any"))) {
    return res.status(400).json({ success: false, msg: "Please enter a valid phone number." });
  }
  if (company.length > 150) {
    return res.status(400).json({ success: false, msg: "Company name is too long." });
  }
  if (
    !getOtpSecret() ||
    (!isLocalTest && (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL))
  ) {
    console.error("CUSTOMER OTP REQUEST FAILED", {
      category: "configuration",
      stage: "email-provider-config",
    });
    return res.status(503).json({
      success: false,
      msg: "Email verification is temporarily unavailable. Please try again later.",
    });
  }
  if (
    !isLocalTest &&
    (isPlaceholder(process.env.RESEND_API_KEY) || isPlaceholder(process.env.RESEND_FROM_EMAIL))
  ) {
    console.error("CUSTOMER OTP REQUEST FAILED", {
      category: "configuration",
      stage: "email-provider-config",
    });
    return res.status(503).json({
      success: false,
      msg: "Unable to send the verification code. Please try again later.",
    });
  }

  let otpRecord;
  let failureStage = "generate-otp";
  try {
    const code = String(crypto.randomInt(100000, 1000000));

    failureStage = "clear-existing-otp";
    await CustomerEmailOtp.deleteMany({ email, consumedAt: null });

    failureStage = "store-otp";
    otpRecord = await CustomerEmailOtp.create({
      email,
      name,
      phone: phone || undefined,
      company: company || undefined,
      codeHash: hashOtp(email, code),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    if (!isLocalTest) {
      failureStage = "send-email";
      await sendCustomerOtp(email, code);
    }

    const response = isLocalTest
      ? {
          success: true,
          msg: "Development verification code generated.",
          developmentOtp: code,
        }
      : {
          success: true,
          msg: "If the address can receive email, a verification code has been sent.",
        };
    return res.json(response);
  } catch {
    if (otpRecord?._id) {
      try {
        await CustomerEmailOtp.deleteOne({ _id: otpRecord._id });
      } catch {
        console.error("CUSTOMER OTP CLEANUP FAILED", {
          category: "mongodb",
          stage: "delete-failed-otp",
        });
      }
    }
    const category = failureStage === "send-email"
      ? "resend"
      : ["clear-existing-otp", "store-otp"].includes(failureStage)
        ? "mongodb"
        : "internal";
    console.error("CUSTOMER OTP REQUEST FAILED", { category, stage: failureStage });
    return res.status(503).json({
      success: false,
      msg: "Unable to send the verification code. Please try again later.",
    });
  }
});

/**
 * @route POST /api/customer-auth/verify-otp
 * Verify email ownership and issue the existing customer JWT.
 */
router.post("/verify-otp", otpVerifyLimiter, ensureConfigured, async (req, res) => {
  const email = str(req.body?.email).toLowerCase();
  const code = str(req.body?.code);

  if (!validator.isEmail(email) || email.length > 254 || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ success: false, msg: "Enter a valid email and 6-digit code." });
  }
  if (!getOtpSecret()) {
    return res.status(503).json({ success: false, msg: "Email verification is unavailable." });
  }

  try {
    const now = new Date();
    const otp = await CustomerEmailOtp.findOne({
      email,
      consumedAt: null,
      expiresAt: { $gt: now },
      attempts: { $lt: 5 },
    }).sort({ createdAt: -1 }).select("+codeHash");

    if (!otp) {
      return res.status(400).json({
        success: false,
        msg: "The code is invalid or expired. Request a new code.",
      });
    }

    const expected = Buffer.from(hashOtp(email, code), "hex");
    const actual = Buffer.from(otp.codeHash, "hex");
    const valid = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

    if (!valid) {
      await CustomerEmailOtp.updateOne(
        { _id: otp._id, consumedAt: null, attempts: otp.attempts },
        { $inc: { attempts: 1 } }
      );
      return res.status(400).json({ success: false, msg: "Incorrect verification code." });
    }

    // Atomic consume: the same OTP cannot be used twice by concurrent requests.
    const consumed = await CustomerEmailOtp.findOneAndUpdate(
      {
        _id: otp._id,
        consumedAt: null,
        expiresAt: { $gt: now },
        attempts: { $lt: 5 },
      },
      { $set: { consumedAt: now } },
      { new: true }
    );

    if (!consumed) {
      return res.status(400).json({
        success: false,
        msg: "The code is invalid or expired. Request a new code.",
      });
    }

    let customer = await Customer.findOne({ email }).select("+passwordHash");

    if (customer && customer.status !== "active") {
      return res.status(403).json({ success: false, msg: "This customer account is disabled." });
    }

    if (!customer) {
      try {
        customer = await Customer.create({
          name: consumed.name,
          email,
          phone: consumed.phone || undefined,
          company: consumed.company || undefined,
        });
      } catch (err) {
        if (err?.code !== 11000) throw err;
        customer = await Customer.findOne({ email }).select("+passwordHash");
        if (!customer || customer.status !== "active") {
          return res.status(403).json({ success: false, msg: "Unable to verify this customer account." });
        }
      }
    } else {
      let changed = false;
      if (!customer.phone && consumed.phone) {
        customer.phone = consumed.phone;
        changed = true;
      }
      if (!customer.company && consumed.company) {
        customer.company = consumed.company;
        changed = true;
      }
      if (changed) await customer.save();
    }

    await Customer.updateOne(
      { _id: customer._id },
      { $set: { lastLoginAt: new Date() } }
    );

    return res.json({
      success: true,
      msg: "Email verified successfully.",
      token: signCustomerToken(customer),
      customer: customer.toSafeJSON(),
    });
  } catch (err) {
    console.error("CUSTOMER OTP VERIFY ERROR:", err.message);
    return res.status(500).json({ success: false, msg: "Server error" });
  }
});

router.post("/register", authLimiter, ensureConfigured, async (req, res) => {
  const name = str(req.body?.name);
  const email = str(req.body?.email).toLowerCase();
  const password = rawPassword(req.body?.password);
  const phone = str(req.body?.phone);
  const company = str(req.body?.company);

  if (!name || name.length > 100) {
    return res.status(400).json({ success: false, msg: "Please enter your name." });
  }
  if (!validator.isEmail(email) || email.length > 254) {
    return res.status(400).json({ success: false, msg: "Please enter a valid email address." });
  }
  if (password.length < PASSWORD_MIN_LENGTH || Buffer.byteLength(password, "utf8") > PASSWORD_MAX_BYTES) {
    return res.status(400).json({
      success: false,
      msg: `Password must be at least ${PASSWORD_MIN_LENGTH} characters and no longer than ${PASSWORD_MAX_BYTES} bytes.`,
    });
  }
  if (phone && (phone.length > 20 || !validator.isMobilePhone(phone, "any"))) {
    return res.status(400).json({ success: false, msg: "Please enter a valid phone number." });
  }
  if (company.length > 150) {
    return res.status(400).json({ success: false, msg: "Company name is too long." });
  }

  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const customer = await Customer.create({
      name,
      email,
      passwordHash,
      phone: phone || undefined,
      company: company || undefined,
    });

    res.status(201).json({
      success: true,
      msg: "Account created successfully.",
      token: signCustomerToken(customer),
      customer: customer.toSafeJSON(),
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ success: false, msg: "An account with this email already exists." });
    }
    console.error("CUSTOMER REGISTER ERROR:", err.message);
    res.status(500).json({ success: false, msg: "Server error" });
  }
});

/**
 * @route   POST /api/customer-auth/login
 * @desc    Log in a SaaS customer
 */
router.post("/login", authLimiter, ensureConfigured, async (req, res) => {
  const email = str(req.body?.email).toLowerCase();
  const password = rawPassword(req.body?.password);

  if (!email || !password) {
    return res.status(400).json({ success: false, msg: "Email and password are required." });
  }

  try {
    const customer = await Customer.findOne({ email }).select("+passwordHash");
    const passwordOk = await bcrypt.compare(password, customer?.passwordHash || DUMMY_HASH);

    if (!customer || !customer.passwordHash || !passwordOk || customer.status !== "active") {
      return res.status(401).json({ success: false, msg: INVALID_LOGIN });
    }

    await Customer.updateOne({ _id: customer._id }, { $set: { lastLoginAt: new Date() } });

    res.json({
      success: true,
      msg: "Login successful.",
      token: signCustomerToken(customer),
      customer: customer.toSafeJSON(),
    });
  } catch (err) {
    console.error("CUSTOMER LOGIN ERROR:", err.message);
    res.status(500).json({ success: false, msg: "Server error" });
  }
});

/**
 * @route   GET /api/customer-auth/me
 * @desc    Current customer's profile
 */
router.get("/me", requireCustomer, (req, res) => {
  res.json({ success: true, customer: req.customer.toSafeJSON() });
});

export default router;

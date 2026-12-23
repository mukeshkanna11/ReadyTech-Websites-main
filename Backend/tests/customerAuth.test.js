// Customer auth + billing model tests. Model DB calls are mocked with jest.spyOn,
// so these tests never connect to MongoDB.
import { jest } from "@jest/globals";
import crypto from "node:crypto";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

const STAFF_SECRET = "staff-secret-for-tests-only-0000000000";
const CUSTOMER_SECRET = "customer-secret-for-tests-only-1111111111";
process.env.JWT_SECRET = STAFF_SECRET;
process.env.CUSTOMER_JWT_SECRET = CUSTOMER_SECRET;

const sendCustomerOtpMock = jest.fn();
jest.unstable_mockModule("../utils/sendCustomerOtp.js", () => ({
  sendCustomerOtp: sendCustomerOtpMock,
}));

const { default: Customer } = await import("../models/Customer.js");
const { default: CustomerEmailOtp } = await import("../models/CustomerEmailOtp.js");
const { default: Subscription } = await import("../models/Subscription.js");
const { default: PaymentEvent } = await import("../models/PaymentEvent.js");
const { default: customerAuthRoutes } = await import("../routes/customerAuth.js");
const { CUSTOMER_JWT_AUDIENCE, CUSTOMER_JWT_ISSUER, signCustomerToken } = await import(
  "../middleware/customerAuth.js"
);
const { requireAuth } = await import("../middleware/authMiddleware.js");

const app = express();
app.set("trust proxy", 1);
app.use(express.json());
app.use("/api/customer-auth", customerAuthRoutes);
// a staff-protected route, to prove customer tokens are rejected by staff middleware
app.get("/staff-only", requireAuth, (req, res) => res.json({ ok: true }));

const otpRequestBody = {
  name: "Asha",
  email: "asha@example.com",
  phone: "+14155552671",
  company: "Asha Traders",
};

const requestOtp = (ip, body = otpRequestBody) =>
  request(app)
    .post("/api/customer-auth/request-otp")
    .set("X-Forwarded-For", ip)
    .send(body);

const makeCustomer = (overrides = {}) =>
  new Customer({ name: "Asha", email: "asha@example.com", passwordHash: "x", ...overrides });

const mockFindOneWithPassword = (doc) =>
  jest.spyOn(Customer, "findOne").mockReturnValue({ select: () => Promise.resolve(doc) });

beforeEach(() => {
  process.env.JWT_SECRET = STAFF_SECRET;
  process.env.CUSTOMER_JWT_SECRET = CUSTOMER_SECRET;
  process.env.CUSTOMER_OTP_SECRET = "otp-secret-for-tests-only-111111111111111111111111";
  process.env.RESEND_API_KEY = "re_test_mock_only";
  process.env.RESEND_FROM_EMAIL = "ReadyTech Local Test <test@example.test>";
  process.env.BACKEND_LOCAL_TEST = "";
  sendCustomerOtpMock.mockReset();
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => mongoose.disconnect());

describe("POST /api/customer-auth/request-otp", () => {
  test("stores a hashed, expiring OTP and sends it through the mocked provider", async () => {
    const otpRecord = { _id: new mongoose.Types.ObjectId() };
    const deleteMany = jest.spyOn(CustomerEmailOtp, "deleteMany").mockResolvedValue({});
    const create = jest.spyOn(CustomerEmailOtp, "create").mockResolvedValue(otpRecord);
    sendCustomerOtpMock.mockResolvedValue("mock-email-id");

    const startedAt = Date.now();
    const res = await requestOtp("198.51.100.101");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      msg: "If the address can receive email, a verification code has been sent.",
    });
    expect(deleteMany).toHaveBeenCalledWith({ email: otpRequestBody.email, consumedAt: null });
    const savedOtp = create.mock.calls[0][0];
    const sentCode = sendCustomerOtpMock.mock.calls[0][1];
    expect(sentCode).toMatch(/^\d{6}$/);
    expect(savedOtp.codeHash).not.toBe(sentCode);
    expect(savedOtp.codeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(savedOtp.expiresAt.getTime()).toBeGreaterThanOrEqual(startedAt + 9 * 60 * 1000);
    expect(savedOtp.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 10 * 60 * 1000);
    expect(sendCustomerOtpMock).toHaveBeenCalledWith(otpRequestBody.email, sentCode);
    expect(JSON.stringify(res.body)).not.toContain(sentCode);
  });

  test("returns the generic error, logs only the Resend stage, and removes the failed OTP", async () => {
    const otpRecord = { _id: new mongoose.Types.ObjectId() };
    jest.spyOn(CustomerEmailOtp, "deleteMany").mockResolvedValue({});
    jest.spyOn(CustomerEmailOtp, "create").mockResolvedValue(otpRecord);
    const deleteOne = jest.spyOn(CustomerEmailOtp, "deleteOne").mockResolvedValue({});
    const providerSecret = "provider-error-secret-sentinel";
    sendCustomerOtpMock.mockRejectedValue(new Error(providerSecret));
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => {});

    const res = await requestOtp("198.51.100.102");

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      success: false,
      msg: "Unable to send the verification code. Please try again later.",
    });
    expect(deleteOne).toHaveBeenCalledWith({ _id: otpRecord._id });
    expect(errorLog).toHaveBeenCalledWith("CUSTOMER OTP REQUEST FAILED", {
      category: "resend",
      stage: "send-email",
    });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(providerSecret);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(sendCustomerOtpMock.mock.calls[0][1]);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(otpRequestBody.email);
    expect(JSON.stringify(res.body)).not.toContain(providerSecret);
  });

  test("identifies database failures without logging exception details or calling email", async () => {
    const databaseSecret = "database-error-secret-sentinel";
    jest.spyOn(CustomerEmailOtp, "deleteMany").mockResolvedValue({});
    jest.spyOn(CustomerEmailOtp, "create").mockRejectedValue(new Error(databaseSecret));
    const deleteOne = jest.spyOn(CustomerEmailOtp, "deleteOne");
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => {});

    const res = await requestOtp("198.51.100.103");

    expect(res.status).toBe(503);
    expect(res.body.msg).toBe("Unable to send the verification code. Please try again later.");
    expect(sendCustomerOtpMock).not.toHaveBeenCalled();
    expect(deleteOne).not.toHaveBeenCalled();
    expect(errorLog).toHaveBeenCalledWith("CUSTOMER OTP REQUEST FAILED", {
      category: "mongodb",
      stage: "store-otp",
    });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(databaseSecret);
  });

  test("fails closed for the local placeholder key without contacting the provider", async () => {
    process.env.RESEND_API_KEY = "re_local_test_placeholder";
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => {});

    const res = await requestOtp("198.51.100.104");

    expect(res.status).toBe(503);
    expect(res.body.msg).toBe("Unable to send the verification code. Please try again later.");
    expect(sendCustomerOtpMock).not.toHaveBeenCalled();
    expect(errorLog).toHaveBeenCalledWith("CUSTOMER OTP REQUEST FAILED", {
      category: "configuration",
      stage: "email-provider-config",
    });
  });

  test("stores and returns a development OTP without calling the provider in local-test mode", async () => {
    process.env.BACKEND_LOCAL_TEST = "true";
    process.env.RESEND_API_KEY = "re_local_test_placeholder";
    const otpRecord = { _id: new mongoose.Types.ObjectId() };
    let savedOtp;
    jest.spyOn(CustomerEmailOtp, "deleteMany").mockResolvedValue({});
    jest.spyOn(CustomerEmailOtp, "create").mockImplementation(async (data) => {
      savedOtp = data;
      return otpRecord;
    });

    const res = await requestOtp("198.51.100.106");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      msg: "Development verification code generated.",
    });
    expect(res.body.developmentOtp).toMatch(/^\d{6}$/);
    expect(savedOtp.codeHash).toBe(
      crypto
        .createHmac("sha256", process.env.CUSTOMER_OTP_SECRET)
        .update(`${otpRequestBody.email}:${res.body.developmentOtp}`)
        .digest("hex")
    );
    expect(sendCustomerOtpMock).not.toHaveBeenCalled();
  });

  test("rate-limits OTP requests after five requests from one client", async () => {
    jest.spyOn(CustomerEmailOtp, "deleteMany").mockResolvedValue({});
    jest.spyOn(CustomerEmailOtp, "create").mockImplementation(async () => ({
      _id: new mongoose.Types.ObjectId(),
    }));
    jest.spyOn(CustomerEmailOtp, "deleteOne").mockResolvedValue({});
    sendCustomerOtpMock.mockResolvedValue("mock-email-id");

    const responses = [];
    for (let i = 0; i < 6; i += 1) {
      responses.push(await requestOtp("198.51.100.105"));
    }

    expect(responses.slice(0, 5).every((res) => res.status === 200)).toBe(true);
    expect(responses[5].status).toBe(429);
    expect(sendCustomerOtpMock).toHaveBeenCalledTimes(5);
  });
});

describe("POST /api/customer-auth/register", () => {
  test("rejects invalid input before touching the database", async () => {
    const create = jest.spyOn(Customer, "create");
    const cases = [
      { name: "", email: "a@b.com", password: "longenough" },
      { name: "A", email: "not-an-email", password: "longenough" },
      { name: "A", email: "a@b.com", password: "short" },
      { name: "A", email: "a@b.com", password: "x".repeat(73) },
      { name: "A", email: { $gt: "" }, password: "longenough" },
    ];
    for (const body of cases) {
      const res = await request(app).post("/api/customer-auth/register").send(body);
      expect(res.status).toBe(400);
    }
    expect(create).not.toHaveBeenCalled();
  });

  test("hashes the password and returns a customer token without the hash", async () => {
    let saved;
    jest.spyOn(Customer, "create").mockImplementation(async (data) => {
      saved = data;
      return makeCustomer(data);
    });

    const res = await request(app)
      .post("/api/customer-auth/register")
      .send({ name: "Asha", email: "Asha@Example.com", password: "correct horse battery" });

    expect(res.status).toBe(201);
    expect(saved.email).toBe("asha@example.com");
    expect(saved.passwordHash).not.toBe("correct horse battery");
    expect(await bcrypt.compare("correct horse battery", saved.passwordHash)).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");

    const payload = jwt.verify(res.body.token, CUSTOMER_SECRET, {
      audience: CUSTOMER_JWT_AUDIENCE,
      issuer: CUSTOMER_JWT_ISSUER,
    });
    expect(payload.typ).toBe("customer");
  });

  test("returns 409 for an existing email", async () => {
    jest.spyOn(Customer, "create").mockRejectedValue(Object.assign(new Error("dup"), { code: 11000 }));
    const res = await request(app)
      .post("/api/customer-auth/register")
      .send({ name: "Asha", email: "asha@example.com", password: "longenough" });
    expect(res.status).toBe(409);
  });

  test("returns 503 when the customer secret is missing or reuses the staff secret", async () => {
    for (const secret of [undefined, "too-short", STAFF_SECRET]) {
      if (secret === undefined) delete process.env.CUSTOMER_JWT_SECRET;
      else process.env.CUSTOMER_JWT_SECRET = secret;
      const res = await request(app)
        .post("/api/customer-auth/register")
        .send({ name: "Asha", email: "asha@example.com", password: "longenough" });
      expect(res.status).toBe(503);
    }
  });
});

describe("POST /api/customer-auth/verify-otp", () => {
  test("accepts only a six-digit email verification code", async () => {
    for (const code of ["", "12345", "12a456", "1234567"]) {
      const res = await request(app)
        .post("/api/customer-auth/verify-otp")
        .send({ email: "asha@example.com", code });
      expect(res.status).toBe(400);
    }
  });
});

describe("POST /api/customer-auth/login", () => {
  test("logs in with the correct password", async () => {
    const customer = makeCustomer({ passwordHash: await bcrypt.hash("longenough", 4) });
    mockFindOneWithPassword(customer);
    const update = jest.spyOn(Customer, "updateOne").mockResolvedValue({});

    const res = await request(app)
      .post("/api/customer-auth/login")
      .send({ email: "asha@example.com", password: "longenough" });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
    expect(update).toHaveBeenCalled();
  });

  test("gives the same generic error for a wrong password, unknown email or disabled account", async () => {
    const hash = await bcrypt.hash("longenough", 4);
    const scenarios = [
      [makeCustomer({ passwordHash: hash }), "wrong-password"],
      [null, "longenough"],
      [makeCustomer({ passwordHash: hash, status: "disabled" }), "longenough"],
    ];
    for (const [doc, password] of scenarios) {
      mockFindOneWithPassword(doc);
      const res = await request(app)
        .post("/api/customer-auth/login")
        .send({ email: "asha@example.com", password });
      expect(res.status).toBe(401);
      expect(res.body.msg).toBe("Invalid email or password.");
      jest.restoreAllMocks();
    }
  });
});

describe("GET /api/customer-auth/me and token isolation", () => {
  test("returns the profile for a valid customer token", async () => {
    const customer = makeCustomer();
    jest.spyOn(Customer, "findById").mockResolvedValue(customer);
    const res = await request(app)
      .get("/api/customer-auth/me")
      .set("Authorization", `Bearer ${signCustomerToken(customer)}`);
    expect(res.status).toBe(200);
    expect(res.body.customer.email).toBe("asha@example.com");
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  test("rejects staff tokens, missing tokens and revoked tokens", async () => {
    const customer = makeCustomer();
    const findById = jest.spyOn(Customer, "findById").mockResolvedValue(customer);
    const staffToken = jwt.sign({ id: customer._id, role: "admin" }, STAFF_SECRET);
    const revokedToken = signCustomerToken(customer);
    customer.tokenVersion = 1;

    for (const header of [`Bearer ${staffToken}`, "", `Bearer ${revokedToken}`]) {
      const res = await request(app).get("/api/customer-auth/me").set("Authorization", header);
      expect(res.status).toBe(401);
    }
    expect(findById).toHaveBeenCalledTimes(1); // only the correctly signed (revoked) token reached the DB
  });

  test("staff middleware rejects customer tokens", async () => {
    const res = await request(app)
      .get("/staff-only")
      .set("Authorization", `Bearer ${signCustomerToken(makeCustomer())}`);
    expect(res.status).toBe(401);
  });
});

describe("billing models", () => {
  test("use their own collections, separate from staff and product data", () => {
    expect(Customer.collection.collectionName).toBe("website_customers");
    expect(Subscription.collection.collectionName).toBe("billing_subscriptions");
    expect(PaymentEvent.collection.collectionName).toBe("billing_payment_events");
    expect(Customer.schema.path("passwordHash").options.select).toBe(false);
  });

  test("Subscription accepts only configured products, paid tiers, integer paise and a valid GSTIN", () => {
    const base = {
      customer: new mongoose.Types.ObjectId(),
      product: "combo",
      tier: "professional",
      environment: "test",
      razorpayPlanId: "plan_x",
      razorpaySubscriptionId: "sub_x",
      amountPaise: 1399900,
      gstin: "27aapfu0939f1zv",
      billingCompany: "Asha Traders",
    };
    expect(new Subscription(base).validateSync()).toBeUndefined();
    expect(new Subscription(base).gstin).toBe("27AAPFU0939F1ZV");
    expect(new Subscription({ ...base, environment: undefined }).validateSync().errors.environment).toBeDefined();
    const bad = new Subscription({
      ...base,
      product: "unknown",
      tier: "enterprise",
      amountPaise: 1.5,
      gstin: "27AAPFU0939F1ZA",
    }).validateSync();
    expect(Object.keys(bad.errors).sort()).toEqual(["amountPaise", "gstin", "product", "tier"]);
    expect(Object.keys(new Subscription({ ...base, gstin: undefined }).validateSync().errors)).toEqual(["gstin"]);
  });

  test("Subscription and PaymentEvent declare the required unique indexes", () => {
    const uniqueFields = (model) =>
      model.schema.indexes().filter(([, opts]) => opts.unique).map(([fields]) => Object.keys(fields)[0]);
    expect(uniqueFields(Subscription)).toContain("razorpaySubscriptionId");
    expect(uniqueFields(PaymentEvent)).toContain("eventId");
    expect(Subscription.schema.indexes().map(([f]) => f)).toContainEqual({ customer: 1, product: 1, status: 1 });
  });

  test("Subscription.forCustomer always scopes queries to one customer", () => {
    const id = new mongoose.Types.ObjectId();
      expect(Subscription.forCustomer(id, { customer: "someone-else", product: "crm" }).getFilter()).toEqual({
      product: "crm",
      customer: id,
    });
    expect(() => Subscription.forCustomer(undefined)).toThrow();
  });
});



    
import { describe, expect, test } from "@jest/globals";
import {
  createLocalTestEnvironment,
  LOCAL_TEST_ENV_FILE,
  validateLocalTestEnvironment,
} from "../utils/localTestSafety.js";

const validLocalEnvironment = (overrides = {}) => ({
  BACKEND_LOCAL_TEST: "true",
  BACKEND_ENV_FILE: LOCAL_TEST_ENV_FILE,
  NODE_ENV: "development",
  MONGO_URI: "mongodb://127.0.0.1:27017/readytech_combo_local_test",
  COMBO_TEST_MODE: "true",
  RAZORPAY_TEST_KEY_ID: "rzp_test_FAKEKEY",
  RAZORPAY_TEST_KEY_SECRET: "fake-test-secret",
  ...overrides,
});

describe("local-test safety", () => {
  test("launcher strips inherited production-sensitive variables and fixes the env file", () => {
    const childEnvironment = createLocalTestEnvironment({
      PATH: "C:\\safe\\node",
      SystemRoot: "C:\\Windows",
      BACKEND_ENV_FILE: "C:\\repo\\Backend\\.env",
      BACKEND_LOCAL_TEST: "false",
      MONGO_URI: "mongodb://production.example/production",
      RAZORPAY_KEY_ID: "rzp_live_fake",
      RAZORPAY_KEY_SECRET: "live-secret",
      COMBO_LIVE_STARTER_TEST_CUSTOMER_ID: "0123456789abcdef01234567",
      NODE_OPTIONS: "--require malicious.js",
    });

    expect(childEnvironment.PATH).toBe("C:\\safe\\node");
    expect(childEnvironment.BACKEND_ENV_FILE).toBe(LOCAL_TEST_ENV_FILE);
    expect(childEnvironment.BACKEND_LOCAL_TEST).toBe("true");
    for (const key of [
      "MONGO_URI",
      "RAZORPAY_KEY_ID",
      "RAZORPAY_KEY_SECRET",
      "COMBO_LIVE_STARTER_TEST_CUSTOMER_ID",
      "NODE_OPTIONS",
    ]) {
      expect(childEnvironment).not.toHaveProperty(key);
    }
  });

  test("rejects a redirected environment file", () => {
    expect(() =>
      validateLocalTestEnvironment(
        validLocalEnvironment({ BACKEND_ENV_FILE: "C:\\repo\\Backend\\.env" })
      )
    ).toThrow("BACKEND_ENV_FILE must point to .env.local.test");
  });

  test("rejects local-test mode outside development", () => {
    expect(() =>
      validateLocalTestEnvironment(validLocalEnvironment({ NODE_ENV: "staging" }))
    ).toThrow("NODE_ENV must be development");
  });

  test("rejects remote MongoDB hosts", () => {
    expect(() =>
      validateLocalTestEnvironment(
        validLocalEnvironment({
          MONGO_URI: "mongodb://production.example:27017/readytech_combo_local_test",
        })
      )
    ).toThrow("MongoDB host must be 127.0.0.1 or localhost");
  });

  test("rejects any database other than the dedicated local test database", () => {
    expect(() =>
      validateLocalTestEnvironment(
        validLocalEnvironment({
          MONGO_URI: "mongodb://127.0.0.1:27017/readytech_production",
        })
      )
    ).toThrow("MongoDB database must be readytech_combo_local_test");
  });

  test("rejects live Razorpay credentials and live webhook settings", () => {
    expect(() =>
      validateLocalTestEnvironment(
        validLocalEnvironment({ RAZORPAY_KEY_ID: "rzp_live_FAKEKEY" })
      )
    ).toThrow("live Razorpay credentials are not allowed");

    expect(() =>
      validateLocalTestEnvironment(
        validLocalEnvironment({ RAZORPAY_TEST_KEY_ID: "rzp_live_FAKEKEY" })
      )
    ).toThrow("live Razorpay credentials are not allowed");

    expect(() =>
      validateLocalTestEnvironment(
        validLocalEnvironment({ RAZORPAY_WEBHOOK_ENVIRONMENT: "LIVE" })
      )
    ).toThrow("live Razorpay credentials are not allowed");
  });

  test("rejects the temporary live customer allowlist", () => {
    expect(() =>
      validateLocalTestEnvironment(
        validLocalEnvironment({
          COMBO_LIVE_STARTER_TEST_CUSTOMER_ID: "0123456789abcdef01234567",
        })
      )
    ).toThrow("temporary live Combo customer allowlist is not allowed");
  });
});

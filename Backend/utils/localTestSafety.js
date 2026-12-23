import path from "node:path";
import { fileURLToPath } from "node:url";

const backendDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LOCAL_TEST_ENV_FILE = path.join(backendDirectory, ".env.local.test");

const SAFE_PARENT_ENVIRONMENT_KEYS = new Set([
  "appdata",
  "comspec",
  "home",
  "localappdata",
  "path",
  "pathext",
  "systemroot",
  "temp",
  "tmp",
  "tmpdir",
  "userprofile",
  "windir",
]);

export function createLocalTestEnvironment(parentEnvironment = process.env) {
  const environment = {};

  for (const [key, value] of Object.entries(parentEnvironment)) {
    if (SAFE_PARENT_ENVIRONMENT_KEYS.has(key.toLowerCase())) {
      environment[key] = value;
    }
  }

  environment.BACKEND_ENV_FILE = LOCAL_TEST_ENV_FILE;
  environment.BACKEND_LOCAL_TEST = "true";
  return environment;
}

export function isLocalTestRuntime(environment = process.env) {
  return (
    environment.BACKEND_LOCAL_TEST === "true" &&
    environment.NODE_ENV === "development" &&
    typeof environment.BACKEND_ENV_FILE === "string" &&
    path.resolve(environment.BACKEND_ENV_FILE) === LOCAL_TEST_ENV_FILE
  );
}

export function validateLocalTestEnvironment(environment = process.env) {
  if (environment.BACKEND_LOCAL_TEST !== "true") return;

  if (path.resolve(environment.BACKEND_ENV_FILE || "") !== LOCAL_TEST_ENV_FILE) {
    throw new Error("Local-test safety: BACKEND_ENV_FILE must point to .env.local.test.");
  }

  if (environment.NODE_ENV !== "development") {
    throw new Error("Local-test safety: NODE_ENV must be development.");
  }

  let mongoUri;
  try {
    mongoUri = new URL(environment.MONGO_URI || "");
  } catch {
    throw new Error("Local-test safety: MONGO_URI must be a valid local MongoDB URI.");
  }

  if (
    mongoUri.protocol !== "mongodb:" ||
    !["127.0.0.1", "localhost"].includes(mongoUri.hostname) ||
    mongoUri.host.includes(",")
  ) {
    throw new Error("Local-test safety: MongoDB host must be 127.0.0.1 or localhost.");
  }

  let databaseName;
  try {
    databaseName = decodeURIComponent(mongoUri.pathname.replace(/^\/+/, ""));
  } catch {
    throw new Error("Local-test safety: MongoDB database name is invalid.");
  }

  if (
    databaseName !== "readytech_combo_local_test" ||
    (mongoUri.searchParams.has("dbName") &&
      mongoUri.searchParams.get("dbName") !== "readytech_combo_local_test")
  ) {
    throw new Error("Local-test safety: MongoDB database must be readytech_combo_local_test.");
  }

  const razorpayKeyId = String(environment.RAZORPAY_KEY_ID || "").trim();
  const razorpayKeySecret = String(environment.RAZORPAY_KEY_SECRET || "").trim();
  const razorpayTestKeyId = String(environment.RAZORPAY_TEST_KEY_ID || "").trim();
  const webhookEnvironment = String(environment.RAZORPAY_WEBHOOK_ENVIRONMENT || "").toLowerCase();
  if (
    razorpayKeyId.startsWith("rzp_live_") ||
    razorpayTestKeyId.startsWith("rzp_live_") ||
    (razorpayKeySecret && !razorpayKeyId.startsWith("rzp_test_")) ||
    webhookEnvironment === "live" ||
    String(environment.RAZORPAY_WEBHOOK_SECRET || "").trim()
  ) {
    throw new Error("Local-test safety: live Razorpay credentials are not allowed.");
  }

  if (String(environment.COMBO_LIVE_STARTER_TEST_CUSTOMER_ID || "").trim()) {
    throw new Error("Local-test safety: the temporary live Combo customer allowlist is not allowed.");
  }
}

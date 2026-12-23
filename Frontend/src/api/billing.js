// src/api/billing.js — shared customer billing helpers used by every product's
// checkout and by the customer subscriptions dashboard.
// Uses its own axios instance with the *customer* token (never the staff token).
import axios from "axios";

const API_BASE_URL =
  import.meta.env.MODE === "development"
    ? "http://localhost:5000/api"
    : "https://readytech-websites.onrender.com/api";

const TOKEN_KEY = "customerToken";

export const getCustomerToken = () => localStorage.getItem(TOKEN_KEY);
export const setCustomerToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearCustomerToken = () => localStorage.removeItem(TOKEN_KEY);

const api = axios.create({ baseURL: API_BASE_URL, headers: { "Content-Type": "application/json" } });
api.interceptors.request.use((config) => {
  const token = getCustomerToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) clearCustomerToken();
    return Promise.reject(err);
  }
);

export const errorMessage = (err, fallback = "Something went wrong. Please try again.") =>
  err?.response?.data?.msg || fallback;

/* ---------- customer account (existing /api/customer-auth endpoints) ---------- */
export const customerLogin = (body) => api.post("/customer-auth/login", body).then((r) => r.data);
export const customerRegister = (body) => api.post("/customer-auth/register", body).then((r) => r.data);
export const requestCustomerOtp = (body) =>
  api.post("/customer-auth/request-otp", body).then((r) => r.data);
export const verifyCustomerOtp = (body) =>
  api.post("/customer-auth/verify-otp", body).then((r) => r.data);
export const fetchCustomer = () => api.get("/customer-auth/me").then((r) => r.data.customer);

/* ---------- subscriptions (same API for every product) ---------- */
export const requestAccess = (body) => api.post("/payments/subscriptions", body).then((r) => r.data);
export const verifyPayment = (body) => api.post("/payments/verify", body).then((r) => r.data);
export const listSubscriptions = () => api.get("/payments/subscriptions").then((r) => r.data.subscriptions);
export const retrySubscription = (id) => api.post(`/payments/subscriptions/${id}/retry`).then((r) => r.data);

export const formatPaise = (paise) =>
  `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/* ---------- Razorpay Checkout ---------- */
let scriptPromise;
const loadRazorpay = () => {
  if (window.Razorpay) return Promise.resolve();
  scriptPromise ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = resolve;
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Could not load Razorpay. Check your connection and try again."));
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
};

/**
 * Opens Razorpay Checkout for a server-issued checkout payload, then verifies the
 * result on the server. Resolves with the server's verify response; rejects with
 * { reason: "dismissed" | "failed" | "unverified", message }.
 * The server decides whether access is granted — never this function.
 */
export async function payWithRazorpay(checkout, description) {
  await loadRazorpay();
  return new Promise((resolve, reject) => {
    // Razorpay keeps the modal open after a failed attempt so the customer can
    // retry inside it; report the failure only if they close the modal.
    let lastFailure = null;
    const rzp = new window.Razorpay({
      ...checkout,
      description,
      theme: { color: "#22d3ee" },
      // Razorpay reported success, but only the server decides access. If server
      // verification fails the customer may still have been charged, so this is
      // "unverified" (check status later), never "failed" and never success.
      handler: (response) =>
        verifyPayment(response).then(resolve, (err) =>
          reject({ reason: "unverified", message: errorMessage(err, "We could not confirm your payment yet.") })
        ),
      modal: {
        ondismiss: () =>
          reject(lastFailure || { reason: "dismissed", message: "Payment was not completed." }),
      },
    });
    rzp.on("payment.failed", (resp) => {
      lastFailure = { reason: "failed", message: resp?.error?.description || "Payment failed." };
    });
    rzp.open();
  });
}

/**
 * Status-only check for "Check Payment Status": re-syncs with Razorpay on the
 * server and NEVER opens checkout or starts a charge.
 * Returns { status: "active" | "pending" | "failed", subscription }.
 */
export async function checkPaymentStatus(subscriptionId) {
  const data = await retrySubscription(subscriptionId);
  if (data.next === "active") return { status: "active", subscription: data.subscription };
  if (data.next === "awaiting_confirmation") return { status: "pending", subscription: data.subscription };
  // "checkout" / "payment_link": Razorpay has no successful payment — customer must choose to retry.
  return { status: "failed", message: "Payment not completed.", subscription: data.subscription };
}

/**
 * Retry/resume payment for an existing subscription (any product).
 * Returns { status: "active" | "pending" | "redirected", subscription? }.
 */
export async function resumePayment(subscriptionId, description) {
  const data = await retrySubscription(subscriptionId);
  if (data.next === "checkout") {
    const verified = await payWithRazorpay(data.checkout, description);
    return { status: verified.subscription?.accessActive ? "active" : "pending", subscription: verified.subscription };
  }
  if (data.next === "payment_link") {
    window.location.assign(data.paymentLink); // Razorpay-hosted page
    return { status: "redirected" };
  }
  return { status: data.next === "active" ? "active" : "pending", subscription: data.subscription };
}

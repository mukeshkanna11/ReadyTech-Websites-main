// Reusable "Request Access → Razorpay → server verification → access" flow.
// Works for any product whose pricing config has `billing.enabled` and whose plan has `billingPlan`.
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FaArrowLeft, FaArrowRight, FaCheckCircle, FaClock, FaExclamationTriangle } from "react-icons/fa";
import {
  customerLogin,
  customerRegister,
  errorMessage,
  requestCustomerOtp,
  verifyCustomerOtp,
  payWithRazorpay,
  requestAccess,
  resumePayment,
  setCustomerToken,
  checkPaymentStatus,
} from "../api/billing";
import { isValidGstin, normalizeGstin } from "../utils/gstin";

export const INPUT_CLASS =
  "w-full px-4 py-3 text-sm text-white border outline-none rounded-xl border-white/10 bg-white/5 placeholder:text-gray-500 focus:border-cyan-400/60";
const PRIMARY_BTN =
  "inline-flex items-center justify-center gap-2 px-6 py-3.5 font-semibold text-black transition rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:scale-[1.01] disabled:opacity-60 disabled:hover:scale-100";
const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-2 px-6 py-3 font-semibold text-white transition border rounded-xl border-white/10 bg-white/5 hover:bg-white/10";


/* ---------- Customer login / register (shared with the dashboard) ---------- */
export const CustomerAccountForm = ({ onAuthenticated }) => {
  const [mode, setMode] = useState("register");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const change = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));
   0.
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data =
        mode === "register"
          ? await customerRegister(form)
          : await customerLogin({ email: form.email, password: form.password });
      setCustomerToken(data.token);
      onAuthenticated(data.customer);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <p className="text-sm text-gray-400">
        {mode === "register" ? "Create your customer account to continue." : "Log in to your customer account."}
      </p>
      {mode === "register" && (
        <input name="name" required maxLength={100} value={form.name} onChange={change} placeholder="Full name" className={INPUT_CLASS} />
      )}
      <input name="email" type="email" required value={form.email} onChange={change} placeholder="Email" className={INPUT_CLASS} />
      <input
        name="password"
        type="password"
        required
        minLength={mode === "register" ? 8 : undefined}
        value={form.password}
        onChange={change}
        placeholder={mode === "register" ? "Password (min 8 characters)" : "Password"}
        autoComplete={mode === "register" ? "new-password" : "current-password"}
        className={INPUT_CLASS}
      />
      {error && <p className="text-sm text-red-400">{error}</p>}
      <button type="submit" disabled={busy} className={PRIMARY_BTN}>
        {busy ? "Please wait..." : mode === "register" ? "Create Account" : "Log In"}
      </button>
      <button
        type="button"
        onClick={() => setMode(mode === "register" ? "login" : "register")}
        className="text-sm text-cyan-400 hover:underline"
      >
        {mode === "register" ? "Already have an account? Log in" : "New here? Create an account"}
      </button>
    </form>
  );
};

/* ---------- Result screens (active / pending) ---------- */
// Access is decided only by the backend: "active" here always comes from a
// server response with accessActive=true, and accessUrl is set by the server.
const Result = ({ result, pricing, onCheckStatus, onBack, busy, error }) => {
  const active = result.status === "active";
  const localTest = result.status === "mock";
  const accessUrl = active ? result.subscription?.accessUrl : null;

  useEffect(() => {
    if (accessUrl) window.location.assign(accessUrl);
  }, [accessUrl]);

  return (
    <div className="max-w-xl py-10 mx-auto text-center">
      <div className="flex items-center justify-center w-16 h-16 mx-auto mb-6 text-2xl rounded-2xl bg-cyan-400/10 text-cyan-300">
        {active ? <FaCheckCircle /> : <FaClock />}
      </div>
      <h3 className="text-2xl font-bold text-white md:text-3xl">
        {active
          ? "Payment verified — access is active"
          : localTest
            ? "Local mock checkout completed"
            : "Payment confirmation pending"}
      </h3>
      <p className="mt-4 text-sm leading-7 text-gray-400 md:text-base">
        {active &&
          (accessUrl
            ? `Redirecting you to ${pricing.label} login...`
            : "Your subscription is active. Our team is setting up your product access — you'll find it in My Subscriptions.")}
        {localTest && result.message}
        {!active && !localTest &&
          "We're waiting for Razorpay to confirm your payment. If you were charged, access is granted automatically once confirmed — please don't pay again."}
      </p>
      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
      <div className="flex flex-wrap justify-center gap-3 mt-8">
        {!active && !localTest && (
          <button onClick={onCheckStatus} disabled={busy} className={PRIMARY_BTN}>
            {busy ? "Checking..." : "Check Payment Status"}
          </button>
        )}
        {accessUrl && (
          <a href={accessUrl} rel="noopener noreferrer" className={PRIMARY_BTN}>
            Continue to Login <FaArrowRight className="text-sm" />
          </a>
        )}
        <Link to="/my-subscriptions" className={SECONDARY_BTN}>My Subscriptions</Link>
        {!accessUrl && (
          <button onClick={onBack} className={SECONDARY_BTN}>
            <FaArrowLeft className="text-sm" /> Back to Plans
          </button>
        )}
      </div>
    </div>
  );
};

/* ---------- Main flow: Request Access → OTP → Razorpay ---------- */
const SubscriptionCheckout = ({ plan, pricing, onBack, summary }) => {
  const [form, setForm] = useState({
    name: "", email: "", company: "", gstin: "", phone: "",
  });
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [subscriptionId, setSubscriptionId] = useState(null);
  const inFlight = useRef(false);

  const description = `${pricing.label} — ${plan.name}`;

  const change = (e) =>
    setForm((p) => ({
      ...p,
      [e.target.name]: e.target.name === "gstin"
        ? e.target.value.toUpperCase()
        : e.target.value,
    }));

  const validateBilling = () => {
    if (!form.name.trim()) return "Please enter your full name.";
    if (!form.email.trim()) return "Please enter your email address.";
    if (!form.company.trim()) return "Please enter your registered company name.";
    if (!isValidGstin(normalizeGstin(form.gstin))) return "Please enter a valid GSTIN.";
    return "";
  };

  const handlePayment = async (run) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");

    try {
      setResult(await run());
    } catch (err) {
      if (err?.reason) {
        const failed = err.reason !== "unverified";
        setResult({
          status: failed ? "failed" : "pending",
          message: err.message,
        });
        if (failed) {
          window.alert(err.message || "Payment was not completed. You can retry from this page.");
        }
      } else {
        setError(errorMessage(err, err?.message));
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const createPayment = async () => {
    const data = await requestAccess({
      product: pricing.billing.product,
      plan: plan.billingPlan,
      gstin: normalizeGstin(form.gstin),
      company: form.company.trim(),
      phone: form.phone.trim(),
    });

    setSubscriptionId(data.subscription.id);
    if (data.checkout?.localTest === true) {
      return {
        status: "mock",
        subscription: data.subscription,
        message: "Local-only test record created. No payment was made, and no product access was granted.",
      };
    }
    const verified = await payWithRazorpay(data.checkout, description);

    return {
      status: verified.subscription?.accessActive ? "active" : "pending",
      subscription: verified.subscription,
    };
  };

  const requestOtp = async (e) => {
    e.preventDefault();
    const validation = validateBilling();
    if (validation) return setError(validation);
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      await requestCustomerOtp({
        name: form.name.trim(),
        email: form.email.trim(),
        company: form.company.trim(),
        phone: form.phone.trim(),
      });
      setOtpSent(true);
    } catch (err) {
      setError(errorMessage(err, "Unable to send OTP. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const verifyAndPay = (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      setError("Please enter the 6-digit email verification code.");
      return;
    }

    handlePayment(async () => {
      const auth = await verifyCustomerOtp({
        email: form.email.trim(),
        code: otp,
      });

      setCustomer(auth.customer);
      setCustomerToken(auth.token);

      return createPayment();
    });
  };

  const startPayment = (e) => {
    e.preventDefault();
    const validation = validateBilling();
    if (validation) return setError(validation);
    handlePayment(createPayment);
  };

  const retry = () =>
    handlePayment(async () => {
      const r = await resumePayment(subscriptionId, description);
      return r.status === "redirected" ? { status: "pending" } : r;
    });

  const checkStatus = () => handlePayment(() => checkPaymentStatus(subscriptionId));

  const failed = result?.status === "failed";

  if (result && !failed) {
    return (
      <Result
        result={result}
        pricing={pricing}
        onCheckStatus={checkStatus}
        onBack={onBack}
        busy={busy}
        error={error}
      />
    );
  }

  return (
    <div>
      <button onClick={onBack} className="inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-white">
        <FaArrowLeft className="text-xs" />
        Back to plans
      </button>

      <div className="grid gap-8 mt-6 lg:grid-cols-[320px_1fr]">
        {summary}

        {failed ? (
          <div role="alert" className="p-6 border h-fit rounded-2xl border-red-400/30 bg-red-400/[0.05]">
            <p className="flex items-center gap-2 font-semibold text-red-300">
              <FaExclamationTriangle />
              Payment not completed. Payment is required to access this product.
            </p>
            {result.message && <p className="mt-2 text-sm text-gray-400">{result.message}</p>}
            {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
            <button onClick={retry} disabled={busy || !subscriptionId} className={`${PRIMARY_BTN} mt-5`}>
              {busy ? "Please wait..." : "Retry Payment"}
            </button>
          </div>
        ) : (
          <form
            onSubmit={customer ? startPayment : otpSent ? verifyAndPay : requestOtp}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <h3 className="text-xl font-semibold text-white">Request Access</h3>
              <p className="mt-1 text-sm text-gray-400">
                Enter your billing details and verify your email to continue to secure payment.
              </p>
            </div>

            <label className="text-sm text-gray-300">
              Full Name<span className="text-cyan-400"> *</span>
              <input
                name="name"
                required
                maxLength={100}
                value={form.name}
                onChange={change}
                disabled={Boolean(customer)}
                placeholder="Your full name"
                className={`${INPUT_CLASS} mt-1.5`}
              />
            </label>

            <label className="text-sm text-gray-300">
              Email Address<span className="text-cyan-400"> *</span>
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                value={form.email}
                onChange={change}
                disabled={otpSent || Boolean(customer)}
                placeholder="name@company.com"
                className={`${INPUT_CLASS} mt-1.5`}
              />
            </label>

            <label className="text-sm text-gray-300">
              Registered Company Name<span className="text-cyan-400"> *</span>
              <input
                name="company"
                required
                maxLength={150}
                value={form.company}
                onChange={change}
                disabled={Boolean(customer)}
                placeholder="Company name"
                className={`${INPUT_CLASS} mt-1.5`}
              />
            </label>

            <label className="text-sm text-gray-300">
              GSTIN<span className="text-cyan-400"> *</span>
              <input
                name="gstin"
                required
                maxLength={15}
                pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z]"
                title="15-character GSTIN, e.g. 27AAPFU0939F1ZV"
                value={form.gstin}
                onChange={change}
                disabled={Boolean(customer)}
                placeholder="15-character GSTIN"
                className={`${INPUT_CLASS} mt-1.5 uppercase`}
              />
            </label>

            <label className="text-sm text-gray-300 sm:col-span-2">
              Phone Number
              <input
                name="phone"
                type="tel"
                maxLength={20}
                value={form.phone}
                onChange={change}
                disabled={Boolean(customer)}
                placeholder="Phone number"
                className={`${INPUT_CLASS} mt-1.5`}
              />
            </label>

            {otpSent && !customer && (
              <div className="sm:col-span-2">
                <label className="text-sm text-gray-300">
                  Email verification code
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    pattern="[0-9]{6}"
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    className={`${INPUT_CLASS} mt-1.5 tracking-[0.3em]`}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtp("");
                    setError("");
                  }}
                  className="mt-2 text-xs text-cyan-400 hover:underline"
                >
                  Change email or billing details
                </button>
              </div>
            )}

            {customer && (
              <p className="text-sm text-emerald-400 sm:col-span-2">
                Email verified: {customer.email}
              </p>
            )}

            {error && <p className="text-sm text-red-400 sm:col-span-2">{error}</p>}

            <button type="submit" disabled={busy} className={`${PRIMARY_BTN} sm:col-span-2`}>
              {busy
                ? "Please wait..."
                : customer
                  ? `Continue to Pay ${plan.price}${plan.period || ""}`
                  : otpSent
                    ? "Verify OTP & Continue to Payment"
                    : "Send Email Verification Code"}
              {!busy && <FaArrowRight className="text-sm" />}
            </button>

            <p className="text-xs text-gray-500 sm:col-span-2">
              Your email must be verified before payment. Payments are processed securely by Razorpay.
              Product access is activated only after the server verifies your payment. Prices exclude applicable taxes.
            </p>
          </form>
        )}
      </div>
    </div>
  );
};

export default SubscriptionCheckout;

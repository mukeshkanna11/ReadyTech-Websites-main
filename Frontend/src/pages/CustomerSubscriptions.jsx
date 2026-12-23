// Customer dashboard: subscriptions and payment status for every product (same view for all).
import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { FaArrowRight, FaSyncAlt } from "react-icons/fa";
import { CustomerAccountForm } from "../components/SubscriptionCheckout";
import {
  clearCustomerToken,
  errorMessage,
  formatPaise,
  getCustomerToken,
  listSubscriptions,
  resumePayment,
} from "../api/billing";

const STATUS_LABELS = {
  created: ["Awaiting payment", "text-amber-300 bg-amber-400/10"],
  authenticated: ["Payment authorised — confirming", "text-sky-300 bg-sky-400/10"],
  active: ["Active", "text-emerald-300 bg-emerald-400/10"],
  pending: ["Payment failed — retrying", "text-amber-300 bg-amber-400/10"],
  halted: ["Payment failed — action needed", "text-red-300 bg-red-400/10"],
  paused: ["Paused", "text-gray-300 bg-white/10"],
  cancelled: ["Cancelled", "text-gray-300 bg-white/10"],
  completed: ["Completed", "text-gray-300 bg-white/10"],
  expired: ["Expired", "text-gray-300 bg-white/10"],
};

const SubscriptionRow = ({ sub, onRetry, busy }) => {
  const [label, tone] = STATUS_LABELS[sub.status] || [sub.status, "text-gray-300 bg-white/10"];
  return (
    <div className="flex flex-col gap-4 p-5 border rounded-2xl border-white/10 bg-white/[0.03] md:flex-row md:items-center md:justify-between">
      <div>
        <h3 className="text-lg font-semibold text-white">{sub.productLabel} — {sub.planName}</h3>
        <p className="mt-1 text-sm text-gray-400">
          {formatPaise(sub.amountPaise)}/month · GSTIN {sub.gstin}
          {sub.environment === "test" && " · Test mode"}
        </p>
        <span className={`inline-block mt-2 px-3 py-1 text-xs font-semibold rounded-full ${tone}`}>{label}</span>
      </div>
      <div className="flex flex-wrap gap-3">
        {sub.accessActive && sub.accessUrl && (
          <a
            href={sub.accessUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-black rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500"
          >
            Access Product <FaArrowRight className="text-xs" />
          </a>
        )}
        {sub.accessActive && !sub.accessUrl && (
          <span className="text-sm text-gray-400">Product access is being set up — our team will contact you.</span>
        )}
        {sub.canRetry && (
          <button
            onClick={() => onRetry(sub)}
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white border rounded-xl border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-60"
          >
            <FaSyncAlt className="text-xs" />{" "}
            {sub.status === "created" ? "Complete Payment" : sub.status === "authenticated" ? "Check Payment Status" : "Retry Payment"}
          </button>
        )}
      </div>
    </div>
  );
};

export default function CustomerSubscriptions() {
  const [loggedIn, setLoggedIn] = useState(Boolean(getCustomerToken()));
  const [subs, setSubs] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setSubs(await listSubscriptions());
    } catch (err) {
      if (err.response?.status === 401) setLoggedIn(false);
      else setMessage(errorMessage(err, "Could not load your subscriptions."));
    }
  }, []);

  useEffect(() => {
    if (loggedIn) load();
  }, [loggedIn, load]);

  const retry = async (sub) => {
    if (busyId) return;
    setBusyId(sub._id);
    setMessage("");
    try {
      const r = await resumePayment(sub._id, `${sub.productLabel} — ${sub.planName}`);
      if (r.status === "active") setMessage("Payment verified. Your access is active.");
      else if (r.status === "pending") setMessage("Payment received. Access will activate once Razorpay confirms it.");
    } catch (err) {
      if (err?.reason === "unverified") {
        setMessage(`${err.message} If you were charged, access activates automatically once Razorpay confirms it — please don't pay again.`);
      } else {
        setMessage(err?.reason ? `${err.message} No access has been granted.` : errorMessage(err));
      }
    } finally {
      setBusyId(null);
      load();
    }
  };

  const logout = () => {
    clearCustomerToken();
    setSubs(null);
    setLoggedIn(false);
  };

  return (
    <div className="min-h-screen px-4 pt-32 pb-20 text-white bg-[#050816]">
      <Helmet>
        <title>My Subscriptions | Ready Tech Solutions</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-3xl font-bold">My Subscriptions</h1>
          {loggedIn && (
            <button onClick={logout} className="text-sm text-gray-400 hover:text-white">Log out</button>
          )}
        </div>

        {!loggedIn ? (
          <div className="max-w-md mt-8">
            <CustomerAccountForm onAuthenticated={() => setLoggedIn(true)} />
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {message && <p className="text-sm text-cyan-300">{message}</p>}
            {subs === null && !message && <p className="text-sm text-gray-400">Loading...</p>}
            {subs?.length === 0 && (
              <p className="text-sm text-gray-400">
                You have no subscriptions yet.{" "}
                <Link to="/products" className="text-cyan-400 hover:underline">Browse products</Link>
              </p>
            )}
            {subs?.map((sub) => (
              <SubscriptionRow key={sub._id} sub={sub} onRetry={retry} busy={busyId !== null} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

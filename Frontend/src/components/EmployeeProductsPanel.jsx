import React, { useCallback, useEffect, useState } from "react";

const API = import.meta.env.MODE === "development"
  ? "http://localhost:5000/api"
  : "https://readytech-websites.onrender.com/api";

const headers = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
});

export default function EmployeeProductsPanel() {
  const [products, setProducts] = useState([]);
  const [requests, setRequests] = useState([]);
  const [productId, setProductId] = useState("");
  const [message, setMessage] = useState("");
  const [proposedChanges, setProposedChanges] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [catalogResponse, requestResponse] = await Promise.all([
        fetch(`${API}/products/employee/catalog`, { headers: headers() }),
        fetch(`${API}/products/employee/requests/mine`, { headers: headers() }),
      ]);
      const catalog = await catalogResponse.json();
      const requestData = await requestResponse.json();
      if (!catalogResponse.ok) throw new Error(catalog.message || "Unable to load product catalogue");
      if (!requestResponse.ok) throw new Error(requestData.message || "Unable to load requests");
      setProducts(catalog.products || []);
      setRequests(requestData.requests || []);
      setProductId((current) => current || catalog.products?.[0]?.id || "");
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async (event) => {
    event.preventDefault();
    if (!productId || !message.trim()) {
      setError("Select a product and enter your request.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API}/products/employee/requests`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ productId, message, proposedChanges }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to submit request");
      setMessage("");
      setProposedChanges("");
      setNotice("Your product change request was submitted.");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-xl md:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-300">ReadyTech Workspace</p>
        <h2 className="mt-2 text-2xl font-extrabold md:text-3xl">Products & Suggestions</h2>
        <p className="mt-2 text-sm text-slate-300">Explore the published product catalogue and send suggestions to the admin team.</p>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</div>}

      <div className="grid gap-4 md:grid-cols-2">
        {products.map((product) => (
          <article key={product.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">{product.badge || "ReadyTech Product"}</p>
            <h3 className="mt-2 text-xl font-extrabold text-slate-900">{product.title}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">{product.description}</p>
            {product.features?.length > 0 && <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {product.features.slice(0, 8).map((feature, index) => <li key={index} className="text-xs text-slate-600">✓ {feature}</li>)}
            </ul>}
          </article>
        ))}
      </div>

      <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg">
        <h3 className="text-xl font-bold text-slate-900">Submit a Product Change Request</h3>
        <p className="mt-1 text-sm text-slate-500">Requests are reviewed by an admin. Employees cannot directly publish product changes.</p>
        <div className="mt-4 space-y-3">
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-800" required>
            <option value="">Select product</option>
            {products.map((product) => <option key={product.id} value={product.id}>{product.title}</option>)}
          </select>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={3000} placeholder="Explain your suggestion or requested change..." className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-800" required />
          <textarea value={proposedChanges} onChange={(e) => setProposedChanges(e.target.value)} rows={4} maxLength={10000} placeholder="Optional: proposed wording, feature details or pricing changes..." className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-800" />
          <button disabled={busy || !products.length} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? "Submitting..." : "Submit Request"}</button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg">
        <h3 className="text-xl font-bold text-slate-900">My Request History</h3>
        <div className="mt-4 space-y-3">
          {requests.length === 0 ? <p className="text-sm text-slate-500">You have not submitted any product requests.</p> : requests.map((request) => (
            <article key={request._id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-slate-900">{request.productTitle}</h4>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${request.status === "Pending" ? "bg-amber-100 text-amber-800" : request.status === "Approved" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>{request.status}</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">{request.message}</p>
              {request.reviewNote && <p className="mt-2 text-xs text-slate-500">Admin note: {request.reviewNote}</p>}
              <p className="mt-2 text-xs text-slate-400">{new Date(request.createdAt).toLocaleString()}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

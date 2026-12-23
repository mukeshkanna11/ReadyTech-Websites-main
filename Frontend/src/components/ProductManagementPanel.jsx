import React, { useCallback, useEffect, useMemo, useState } from "react";
import { products as staticProducts } from "../pages/Products";

const API = import.meta.env.MODE === "development"
  ? "http://localhost:5000/api"
  : "https://readytech-websites.onrender.com/api";

const headers = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
});

function cleanCatalog(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === "function" || typeof value === "symbol" || typeof value === "bigint") return undefined;
  if (Array.isArray(value)) return value.map(cleanCatalog).filter((v) => v !== undefined);
  if (typeof value !== "object") return value;
  if (value.$$typeof) return undefined;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "icon")
      .map(([key, item]) => [key, cleanCatalog(item)])
      .filter(([, item]) => item !== undefined)
  );
}

export default function ProductManagementPanel() {
  const [records, setRecords] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [editor, setEditor] = useState("");
  const [requests, setRequests] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const selected = useMemo(
    () => records.find((item) => item.productId === selectedId),
    [records, selectedId]
  );

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      let response = await fetch(`${API}/products/admin`, { headers: headers() });
      let data = await response.json();

      if (!response.ok) throw new Error(data.message || "Unable to load products");

      if (!data.products?.length) {
        const seed = await fetch(`${API}/products/admin/initialize`, {
          method: "POST",
          headers: headers(),
          body: JSON.stringify({ products: staticProducts.map(cleanCatalog) }),
        });
        const seedData = await seed.json();
        if (!seed.ok && seed.status !== 409) {
          throw new Error(seedData.message || "Unable to initialize product catalogue");
        }

        response = await fetch(`${API}/products/admin`, { headers: headers() });
        data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to reload products");
      }

      setRecords(data.products || []);
      setSelectedId((current) =>
        current && data.products?.some((item) => item.productId === current)
          ? current
          : data.products?.[0]?.productId || ""
      );

      const requestResponse = await fetch(`${API}/products/admin/requests`, { headers: headers() });
      const requestData = await requestResponse.json();
      if (requestResponse.ok) setRequests(requestData.requests || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (selected) setEditor(JSON.stringify(selected.draft, null, 2));
  }, [selected]);

  const saveDraft = async () => {
    let draft;
    try {
      draft = JSON.parse(editor);
    } catch {
      setError("Invalid JSON. Please correct the syntax before saving.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API}/products/admin/${selectedId}/draft`, {
        method: "PUT",
        headers: headers(),
        body: JSON.stringify({ draft }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Draft save failed");
      setMessage("Draft saved successfully.");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    if (!window.confirm(`Publish the saved ${selected?.title || "product"} draft to the public website?`)) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API}/products/admin/${selectedId}/publish`, {
        method: "POST",
        headers: headers(),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Publish failed");
      setMessage("Product published successfully. The public website will now use this version.");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const reviewRequest = async (id, status) => {
    const reviewNote = window.prompt(`Optional review note for ${status.toLowerCase()}:`) || "";
    setBusy(true);
    try {
      const response = await fetch(`${API}/products/admin/requests/${id}`, {
        method: "PATCH",
        headers: headers(),
        body: JSON.stringify({ status, reviewNote }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to update request");
      setMessage(`Request ${status.toLowerCase()}.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-xl md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-300">ReadyTech Control Center</p>
            <h2 className="mt-2 text-2xl font-extrabold md:text-3xl">Product Management</h2>
            <p className="mt-2 text-sm text-slate-300">Manage all four product catalogues, pricing, features and published content.</p>
          </div>
          <button onClick={load} disabled={busy} className="rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-50">
            {busy ? "Loading..." : "↻ Refresh"}
          </button>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {records.map((item) => (
            <button key={item.productId} onClick={() => setSelectedId(item.productId)} className={`rounded-2xl border p-4 text-left transition ${selectedId === item.productId ? "border-cyan-300 bg-cyan-300/15" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
              <p className="text-sm font-bold">{item.title}</p>
              <p className="mt-2 text-xs text-slate-300">Draft & published</p>
            </button>
          ))}
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{message}</div>}

      {selected && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
            <div>
              <h3 className="text-xl font-bold text-slate-900">{selected.title}</h3>
              <p className="mt-1 text-xs text-slate-500">Product ID: {selected.productId} · Last published: {selected.publishedAt ? new Date(selected.publishedAt).toLocaleString() : "Not available"}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={saveDraft} disabled={busy} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">Save Draft</button>
              <button onClick={publish} disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">Publish</button>
            </div>
          </div>
          <div className="p-5">
            <div className="mb-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
              Edit the complete product JSON, including plan descriptions, prices, features, limits and comparisons. Product URL, product ID, billing identifiers, plan IDs and billing plan keys are protected and cannot be changed here. Save Draft does not change the public website; Publish makes the saved draft live.
            </div>
            <textarea value={editor} onChange={(e) => setEditor(e.target.value)} spellCheck={false} className="min-h-[560px] w-full rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-6 text-emerald-200 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xl font-bold text-slate-900">Employee Change Requests</h3>
            <p className="text-sm text-slate-500">Review employee suggestions before making changes.</p>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">{requests.filter((r) => r.status === "Pending").length} Pending</span>
        </div>
        {requests.length === 0 ? <p className="text-sm text-slate-500">No employee requests yet.</p> : (
          <div className="space-y-3">
            {requests.map((request) => (
              <article key={request._id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-900">{request.productTitle}</h4>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${request.status === "Pending" ? "bg-amber-100 text-amber-800" : request.status === "Approved" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>{request.status}</span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{request.message}</p>
                {request.proposedChanges && <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{request.proposedChanges}</pre>}
                <p className="mt-2 text-xs text-slate-400">Submitted: {new Date(request.createdAt).toLocaleString()}</p>
                {request.status === "Pending" && <div className="mt-3 flex gap-2">
                  <button onClick={() => reviewRequest(request._id, "Approved")} disabled={busy} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Approve</button>
                  <button onClick={() => reviewRequest(request._id, "Rejected")} disabled={busy} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white">Reject</button>
                </div>}
                {request.reviewNote && <p className="mt-2 text-xs text-slate-500">Review note: {request.reviewNote}</p>}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

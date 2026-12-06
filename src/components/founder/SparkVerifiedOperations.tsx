"use client";

import { useCallback, useEffect, useState } from "react";

type RecordRow = {
  id: string; subject_type: "profile" | "institution"; subject_profile_id: string | null;
  subject_institution_id: string | null; subject_role: string; status: string;
  internally_assigned: boolean; issued_at: string; expires_at: string | null;
  founder_grant_reason: string | null;
  profile: { id: string; full_name: string; email: string; role: string } | null;
  institution: { id: string; name: string; legal_name: string | null } | null;
};
type DirectoryItem = {
  subjectType: "profile" | "institution"; id: string; label: string; detail: string;
  role: string; verification: { status: string; expires_at: string | null; internally_assigned: boolean } | null;
};
type Plan = {
  plan_key: "monthly" | "annual"; display_name: string; amount_kes: number;
  enabled: boolean; benefits: string[];
};
type PlusSubscriptionRow = {
  id: string; subject_type: "profile" | "institution"; plan_key: string; status: string;
  amount_kes: number; benefits_snapshot: string[]; current_period_end: string | null; created_at: string;
  profile: { full_name: string | null; email: string; role: string } | null;
  institution: { name: string; legal_name: string | null } | null;
  payment: { status: string; provider_receipt: string | null; paid_at: string | null } | null;
};

const actions = ["grant", "renew", "suspend", "reinstate", "revoke"] as const;
type Action = typeof actions[number];
const readable = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());

export function SparkVerifiedOperations() {
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscriptions, setSubscriptions] = useState<PlusSubscriptionRow[]>([]);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<DirectoryItem[]>([]);
  const [selected, setSelected] = useState<DirectoryItem | RecordRow | null>(null);
  const [action, setAction] = useState<Action>("grant");
  const [reason, setReason] = useState("");
  const [months, setMonths] = useState(12);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [planDrafts, setPlanDrafts] = useState<Record<string, { amount: string; benefits: string; enabled: boolean }>>({});

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [recordResponse, planResponse, subscriptionResponse] = await Promise.all([
        fetch("/api/founder/verification/records", { credentials: "same-origin", cache: "no-store" }),
        fetch("/api/founder/verification/plus-plans", { credentials: "same-origin", cache: "no-store" }),
        fetch("/api/founder/verification/plus-subscriptions", { credentials: "same-origin", cache: "no-store" }),
      ]);
      const [recordData, planData, subscriptionData] = await Promise.all([recordResponse.json(), planResponse.json(), subscriptionResponse.json()]);
      if (!recordResponse.ok || !planResponse.ok || !subscriptionResponse.ok) throw new Error(recordData.error || planData.error || subscriptionData.error || "Verification management data could not be loaded.");
      setRecords(recordData.records ?? []);
      setPlans(planData.plans ?? []);
      setSubscriptions(subscriptionData.subscriptions ?? []);
      setPlanDrafts(Object.fromEntries((planData.plans ?? []).map((p: Plan) => [p.plan_key, {
        amount: String(p.amount_kes ?? 0), benefits: (p.benefits ?? []).join("\n"), enabled: !!p.enabled,
      }])));
    } catch (e) { setError(e instanceof Error ? e.message : "Verification management is unavailable."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const term = search.trim();
    if (term.length < 3) { setResults([]); return; }
    let cancelled = false;
    const run = async () => {
      try {
        const response = await fetch("/api/founder/verification/directory?q=" + encodeURIComponent(term), { credentials: "same-origin", cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Directory search failed.");
        if (!cancelled) setResults(data.results ?? []);
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "Directory search failed."); }
    };
    void run();
    return () => { cancelled = true; };
  }, [search]);

  function chooseRecord(record: RecordRow) {
    setSelected(record); setReason(""); setAction(record.status === "expired" ? "renew" : record.status === "suspended" ? "reinstate" : "suspend");
  }

  async function runAction() {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    const subjectType = "subjectType" in selected ? selected.subjectType : selected.subject_type;
    const profileId = subjectType === "profile" ? ("id" in selected && "subjectType" in selected ? selected.id : (selected as RecordRow).subject_profile_id) : null;
    const institutionId = subjectType === "institution" ? ("id" in selected && "subjectType" in selected ? selected.id : (selected as RecordRow).subject_institution_id) : null;
    try {
      const response = await fetch("/api/founder/verification/records", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, subjectType, profileId, institutionId, reason, validityMonths: months }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The verification action could not be completed.");
      setNotice("Founder action recorded: " + readable(action) + ".");
      setSelected(null); setReason(""); setSearch(""); setResults([]);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "The verification action could not be completed."); }
    finally { setBusy(false); }
  }

  async function savePlan(plan: Plan) {
    const draft = planDrafts[plan.plan_key];
    const amountKes = Number(draft?.amount);
    const benefits = (draft?.benefits ?? "").split("\n").map(x => x.trim()).filter(Boolean);
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/founder/verification/plus-plans", {
        method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey: plan.plan_key, amountKes, enabled: !!draft?.enabled, benefits }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The plan draft could not be saved.");
      setNotice(plan.display_name + (draft?.enabled ? " activated." : " pricing draft saved."));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "The plan draft could not be saved."); }
    finally { setBusy(false); }
  }

  return <section className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Founder controls</p><h2 className="mt-1 text-xl font-bold text-[#292820]">Verification records & rewards</h2><p className="mt-1 text-xs text-[#898377]">Grant, renew, suspend, reinstate or revoke non-staff verification. Founder and Administrator marks are protected.</p></div>
      <button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg border border-[#e5dfd3] px-3 py-2 text-[11px] font-semibold text-[#625d53] disabled:opacity-50">{loading ? "Refreshing…" : "Refresh records"}</button>
    </div>
    {notice && <p role="status" className="rounded-lg border border-[#d8e9dc] bg-[#f3faf4] p-3 text-xs text-[#356846]">{notice}</p>}
    {error && <p role="alert" className="rounded-lg border border-[#ecd8d3] bg-[#fff6f4] p-3 text-xs text-[#98473d]">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      <article className="rounded-xl border border-[#e9e5dc] bg-white p-4"><p className="text-[10px] font-semibold text-[#888276]">Active verification</p><p className="mt-2 text-2xl font-semibold text-[#39714a]">{records.filter(r => r.status === "verified" && (!r.expires_at || Date.parse(r.expires_at) > Date.now())).length}</p></article>
      <article className="rounded-xl border border-[#e9e5dc] bg-white p-4"><p className="text-[10px] font-semibold text-[#888276]">Suspended</p><p className="mt-2 text-2xl font-semibold text-[#98713a]">{records.filter(r => r.status === "suspended").length}</p></article>
      <article className="rounded-xl border border-[#e9e5dc] bg-white p-4"><p className="text-[10px] font-semibold text-[#888276]">Expired / revoked</p><p className="mt-2 text-2xl font-semibold text-[#8a625c]">{records.filter(r => ["expired", "revoked"].includes(r.status) || (r.status === "verified" && r.expires_at && Date.parse(r.expires_at) <= Date.now())).length}</p></article>
    </div>

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,.85fr)]">
      <section className="rounded-xl border border-[#e9e5dc] bg-white p-5">
        <h3 className="text-sm font-bold text-[#302e28]">Issue a Founder reward</h3>
        <p className="mt-1 text-[11px] leading-5 text-[#898377]">Search an active instructor, student or institution. Founder rewards are separately recorded from application approvals.</p>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email or institution…" className="mt-4 w-full rounded-lg border border-[#e4ded2] px-3 py-2.5 text-xs outline-none focus:border-[#b18c4e]" />
        {search.trim().length >= 3 && <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-[#eee9e0]">
          {results.length ? results.map(item => <button key={item.subjectType + item.id} type="button" onClick={() => { setSelected(item); setAction(item.verification?.status === "suspended" ? "reinstate" : item.verification?.status === "verified" || item.verification?.status === "expired" ? "renew" : "grant"); setReason(""); }} disabled={item.verification?.status === "revoked"} className="flex w-full items-center justify-between gap-3 border-b border-[#f0ede7] px-3 py-3 text-left last:border-0 hover:bg-[#faf8f3]">
            <span className="min-w-0"><span className="block truncate text-xs font-semibold text-[#403d35]">{item.label}</span><span className="mt-1 block truncate text-[10px] text-[#918a7d]">{item.detail} · {readable(item.role)}</span></span>
            <span className="shrink-0 text-[10px] font-bold text-[#8b6b35]">{item.verification?.status ? readable(item.verification.status) : "Unverified"} · {item.verification?.status === "revoked" ? "Unavailable" : "Select"}</span>
          </button>) : <p className="p-3 text-xs text-[#918a7d]">No matching active identities.</p>}
        </div>}
        <div className="mt-5 border-t border-[#eee9e0] pt-4">
          <h4 className="text-xs font-bold text-[#403d35]">Current verification records</h4>
          <div className="mt-3 max-h-[430px] space-y-2 overflow-y-auto">
            {records.map(record => {
              const name = record.subject_type === "institution" ? record.institution?.name : record.profile?.full_name || record.profile?.email;
              return <div key={record.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#eee9e0] p-3">
                <div className="min-w-0"><p className="truncate text-xs font-semibold text-[#403d35]">{name || "Unknown identity"}</p><p className="mt-1 text-[10px] text-[#918a7d]">{readable(record.subject_role)} · {readable(record.status)} · {record.expires_at ? "Expires " + new Date(record.expires_at).toLocaleDateString("en-KE") : "No expiry"}</p></div>
                <button type="button" disabled={record.internally_assigned} onClick={() => chooseRecord(record)} className="rounded-md border border-[#e6dfd2] px-3 py-2 text-[10px] font-bold text-[#71603f] disabled:cursor-not-allowed disabled:opacity-40">{record.internally_assigned ? "Protected" : record.status === "revoked" ? "Revoked" : "Manage"}</button>
              </div>;
            })}
            {!records.length && <p className="text-xs text-[#918a7d]">{loading ? "Loading records…" : "No verification records yet."}</p>}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-[#e9e5dc] bg-white p-5">
        <h3 className="text-sm font-bold text-[#302e28]">Verified Plus pricing drafts</h3>
        <p className="mt-1 text-[11px] leading-5 text-[#898377]">Configure monthly and annual subscription pricing and benefit descriptions. Enable checkout only after the Verified Plus revenue stream is activated in Founder Commercial Controls.</p>
        <div className="mt-4 space-y-4">
          {plans.map(plan => <div key={plan.plan_key} className="rounded-lg border border-[#eee9e0] p-4">
            <div className="flex items-center justify-between gap-2"><h4 className="text-xs font-bold text-[#403d35]">{plan.display_name}</h4><span className="rounded-full bg-[#f4f1e9] px-2 py-1 text-[9px] font-bold text-[#786b52]">{planDrafts[plan.plan_key]?.enabled ? "Enabled" : "Draft only"}</span></div>
            <label className="mt-3 block text-[10px] font-semibold text-[#716b60]">Price (KSh)<input inputMode="numeric" value={planDrafts[plan.plan_key]?.amount ?? "0"} onChange={e => setPlanDrafts(old => ({ ...old, [plan.plan_key]: { ...old[plan.plan_key], amount: e.target.value } }))} className="mt-1.5 w-full rounded-md border border-[#e4ded2] px-3 py-2 text-xs" /></label>
            <label className="mt-3 flex items-center gap-2 text-[10px] font-semibold text-[#716b60]"><input type="checkbox" checked={!!planDrafts[plan.plan_key]?.enabled} onChange={e => setPlanDrafts(old => ({ ...old, [plan.plan_key]: { ...old[plan.plan_key], enabled: e.target.checked } }))} /> Enable checkout for this plan</label>
            <label className="mt-3 block text-[10px] font-semibold text-[#716b60]">Included benefits (one per line)<textarea rows={4} value={planDrafts[plan.plan_key]?.benefits ?? ""} onChange={e => setPlanDrafts(old => ({ ...old, [plan.plan_key]: { ...old[plan.plan_key], benefits: e.target.value } }))} className="mt-1.5 w-full rounded-md border border-[#e4ded2] px-3 py-2 text-xs" placeholder="Add the benefits included in Verified Plus…" /></label>
            <button type="button" disabled={busy} onClick={() => void savePlan(plan)} className="mt-3 rounded-lg border border-[#e5dfd3] px-3 py-2 text-[10px] font-bold text-[#625d53] disabled:opacity-50">{planDrafts[plan.plan_key]?.enabled ? "Save plan settings" : "Save pricing draft"}</button>
          </div>)}
        </div>
      </section>
    </div>

    <section className="rounded-xl border border-[#e9e5dc] bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Billing oversight</p><h3 className="mt-1 text-sm font-bold text-[#302e28]">Verified Plus subscriptions</h3><p className="mt-1 text-[11px] text-[#898377]">Review subscriber identity, billing period and M-Pesa settlement reference.</p></div>
        <div className="flex gap-4 text-[10px] text-[#777166]"><span>Active <b className="ml-1 text-[#39714a]">{subscriptions.filter(s => s.status === "active").length}</b></span><span>Pending <b className="ml-1 text-[#98713a]">{subscriptions.filter(s => s.status === "pending").length}</b></span></div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead><tr className="border-b border-[#eee9e0] text-[9px] uppercase tracking-wider text-[#918a7d]"><th className="px-2 py-3">Subscriber</th><th className="px-2 py-3">Plan</th><th className="px-2 py-3">Amount</th><th className="px-2 py-3">Status</th><th className="px-2 py-3">Period end</th><th className="px-2 py-3">M-Pesa receipt</th></tr></thead>
          <tbody>{subscriptions.map(item => <tr key={item.id} className="border-b border-[#f1eee8] last:border-0">
            <td className="px-2 py-3"><span className="block font-semibold text-[#403d35]">{item.subject_type === "institution" ? item.institution?.name || "Institution" : item.profile?.full_name || item.profile?.email || "Account"}</span><span className="mt-1 block text-[9px] text-[#918a7d]">{item.subject_type === "profile" ? item.profile?.email : item.institution?.legal_name || "Institution account"}</span></td>
            <td className="px-2 py-3 capitalize">{item.plan_key}</td>
            <td className="px-2 py-3 tabular-nums">KSh {Number(item.amount_kes).toLocaleString("en-KE")}</td>
            <td className="px-2 py-3"><span className="rounded-full bg-[#f4f1e9] px-2 py-1 text-[9px] font-bold">{readable(item.status)}</span></td>
            <td className="px-2 py-3">{item.current_period_end ? new Date(item.current_period_end).toLocaleDateString("en-KE") : "—"}</td>
            <td className="px-2 py-3 font-mono text-[10px]">{item.payment?.provider_receipt || (item.payment?.status === "pending" ? "Awaiting callback" : "—")}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!subscriptions.length && <p className="mt-3 text-xs text-[#918a7d]">{loading ? "Loading subscriptions…" : "No Verified Plus subscriptions yet."}</p>}
    </section>

    {selected && <div className="fixed inset-0 z-[100] grid place-items-center bg-black/45 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="spark-verified-action-title" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3"><div><p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Founder authority</p><h3 id="spark-verified-action-title" className="mt-1 text-lg font-bold text-[#292820]">Manage verification</h3></div><button type="button" onClick={() => setSelected(null)} className="rounded-md px-2 py-1 text-sm text-[#817a6e]">Close</button></div>
        <p className="mt-2 text-xs text-[#817a6e]">{("label" in selected ? selected.label : selected.subject_type === "institution" ? selected.institution?.name : selected.profile?.full_name || selected.profile?.email) || "Selected identity"}</p>
        <label className="mt-4 block text-[10px] font-semibold text-[#716b60]">Action<select value={action} onChange={e => setAction(e.target.value as Action)} className="mt-1.5 w-full rounded-md border border-[#e4ded2] bg-white px-3 py-2.5 text-xs">
          {actions.map(value => <option key={value} value={value}>{readable(value)}</option>)}
        </select></label>
        {["grant", "renew", "reinstate"].includes(action) && <label className="mt-3 block text-[10px] font-semibold text-[#716b60]">Validity (months)<select value={months} onChange={e => setMonths(Number(e.target.value))} className="mt-1.5 w-full rounded-md border border-[#e4ded2] bg-white px-3 py-2.5 text-xs">{[3,6,12,18,24].map(n => <option key={n} value={n}>{n} months</option>)}</select></label>}
        <label className="mt-3 block text-[10px] font-semibold text-[#716b60]">Reason (required for audit)<textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={1000} rows={3} placeholder="Explain why this verification action is being taken (10–1,000 characters)." className="mt-1.5 w-full rounded-md border border-[#e4ded2] px-3 py-2.5 text-xs" /></label>
        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setSelected(null)} className="rounded-lg border border-[#e5dfd3] px-4 py-2.5 text-xs font-semibold text-[#625d53]">Cancel</button><button type="button" disabled={busy || reason.trim().length < 10} onClick={() => void runAction()} className="rounded-lg bg-[#252621] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Confirm action"}</button></div>
      </section>
    </div>}
  </section>;
}

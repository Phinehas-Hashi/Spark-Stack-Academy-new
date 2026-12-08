"use client";
import { useCallback, useEffect, useState } from "react";

type Mode = "payouts" | "refunds";
type Row = Record<string, unknown> & { id: string; status: string; amount_kes: number; reason?: string; provider_reference?: string | null; created_at?: string };
const money = (value: number) => "KSh " + Number(value || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 });

export function FounderSettlementDesk({ mode }: { mode: Mode }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [references, setReferences] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [fees, setFees] = useState<Record<string, string>>({});
  const endpoint = mode === "payouts" ? "/api/founder/instructor-payouts" : "/api/founder/refunds";
  const title = mode === "payouts" ? "Instructor payouts" : "Customer refunds";

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load records.");
      setRows(mode === "payouts" ? data.payouts || [] : data.refunds || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load records."); }
  }, [endpoint, mode]);
  useEffect(() => { void load(); }, [load]);

  async function act(row: Row, action: string) {
    setBusy(row.id); setError(""); setNotice("");
    try {
      const payload = mode === "payouts"
        ? { payoutRequestId: row.id, action, note: notes[row.id] || "", providerReference: references[row.id] || "" }
        : { refundRequestId: row.id, action, note: notes[row.id] || "", providerReference: references[row.id] || "", transactionFeeDeductionKes: Number(fees[row.id] || 0) };
      const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The finance action failed.");
      setNotice(action === "paid" ? "Provider reference reconciled and accounting entries posted." : action === "fee_adjusted" ? `Verified fee recorded. Net refund: ${money(Number(data.netRefundKes))}.` : "Record updated: " + action + ".");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "The finance action failed."); }
    finally { setBusy(""); }
  }

  return <main className="space-y-6">
    <header><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Founder · Finance controls</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#77736b]">{mode === "payouts" ? "Review instructor earnings requests, approve or reject them, and reconcile a completed M-Pesa B2C transfer using its provider receipt." : "No-return policy applies by default. Only exceptional cases are reviewed. The Founder is the sole approval authority; verify the exception, payment evidence and actual provider charge before approving or recording a manual transfer."}</p></header>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
    <section className="space-y-3">
      {rows.length === 0 ? <div className="rounded-xl border border-[#e8e3d9] bg-white p-6 text-sm text-[#898377]">No {mode === "payouts" ? "payout" : "refund"} requests recorded.</div> : rows.map(row => {
        const person = mode === "payouts" ? (row.instructor as { full_name?: string; email?: string } | null) : (row.payer as { full_name?: string; email?: string } | null);
        const payment = row.payment as { order_type?: string; amount_kes?: number; provider_receipt?: string } | null;
        const gross = Number(row.requested_amount_kes ?? row.amount_kes);
        const fee = Number(row.transaction_fee_deduction_kes || 0);
        const feeVerified = Boolean(row.fee_verified_by);
        const allowed = mode === "payouts" ? ["requested", "under_review", "approved", "processing"].includes(row.status) : ["requested", "approved", "processing"].includes(row.status);
        return <article key={row.id} className="rounded-xl border border-[#e8e3d9] bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-sm font-bold">{person?.full_name || person?.email || (mode === "payouts" ? "Instructor" : "Learner")}</p><p className="mt-1 text-[10px] text-[#898377]">{mode === "payouts" ? "M-Pesa " + String(row.mpesa_phone || "") + " · " + String(row.period_start || "") + " to " + String(row.period_end || "") : String(payment?.order_type || "Payment") + " · Original " + money(Number(payment?.amount_kes || 0))}</p><p className="mt-1 text-[10px] text-[#a09a8e]">{row.created_at ? new Date(String(row.created_at)).toLocaleString("en-KE") : ""}</p></div>
            <div className="text-right"><p className="text-lg font-bold">{money(Number(row.amount_kes))}</p><span className="inline-flex rounded-full bg-[#f5f1e8] px-2.5 py-1 text-[9px] font-semibold capitalize text-[#80602c]">{row.status}</span></div>
          </div>
          {mode === "refunds" && <>
            <p className="mt-3 rounded-lg border border-[#eee5d5] bg-[#fbf8f1] p-3 text-[10px] font-semibold text-[#80602c]">Exception claimed: {String(row.exception_type || "Legacy request — no exception category recorded")} · Policy: {String(row.refund_policy_version || "Not recorded")}</p><p className="mt-2 rounded-lg bg-[#f8f6f1] p-3 text-xs leading-5 text-[#625d53]">{String(row.reason || "No reason provided")}</p>
            <div className="mt-3 grid gap-2 rounded-lg border border-[#eee8dc] p-3 text-xs sm:grid-cols-3">
              <p>Gross requested <strong className="block">{money(gross)}</strong></p><p>Verified provider fee <strong className="block">{feeVerified ? money(fee) : "Pending verification"}</strong></p><p>Net refund <strong className="block">{money(Number(row.amount_kes))}</strong></p>
            </div>
            {row.proof_url ? <a href={String(row.proof_url)} target="_blank" rel="noreferrer" className="mt-3 inline-flex text-xs font-semibold text-[#8a682f] underline">View payment proof · {String(row.proof_original_filename || "Attachment")}</a> : <p className="mt-3 text-[10px] text-red-700">Payment proof missing — do not approve.</p>}
            {row.fee_note ? <p className="mt-2 text-[10px] text-[#77736b]">Fee evidence: {String(row.fee_note)}</p> : null}
          </>}
          {allowed && <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr]">
            <label className="block text-[10px] font-semibold text-[#77736b]">Review / fee evidence note<input value={notes[row.id] || ""} onChange={e => setNotes(v => ({ ...v, [row.id]: e.target.value }))} maxLength={500} placeholder={mode === "refunds" ? "Identify provider statement/receipt proving the fee" : "Optional finance note"} className="mt-1.5 h-10 w-full rounded-lg border border-[#e8e3d9] px-3 text-xs"/></label>
            {mode === "refunds" && row.status === "requested" && <label className="block text-[10px] font-semibold text-[#77736b]">Actual non-refundable transaction fee (KES)<input type="number" min="0" max={gross} step="0.01" value={fees[row.id] ?? String(fee)} onChange={e => setFees(v => ({ ...v, [row.id]: e.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-[#e8e3d9] px-3 text-xs"/></label>}
            {mode === "payouts" && ["approved", "processing"].includes(row.status) && <label className="block text-[10px] font-semibold text-[#77736b]">Provider transfer reference<input value={references[row.id] || ""} onChange={e => setReferences(v => ({ ...v, [row.id]: e.target.value }))} maxLength={80} placeholder="Receipt/reference after transfer" className="mt-1.5 h-10 w-full rounded-lg border border-[#e8e3d9] px-3 text-xs"/></label>}
            {mode === "refunds" && ["approved", "processing"].includes(row.status) && <label className="block text-[10px] font-semibold text-[#77736b]">Provider refund reference<input value={references[row.id] || ""} onChange={e => setReferences(v => ({ ...v, [row.id]: e.target.value }))} maxLength={80} placeholder="Actual refund receipt/reference" className="mt-1.5 h-10 w-full rounded-lg border border-[#e8e3d9] px-3 text-xs"/></label>}
          </div>}
          {allowed && <div className="mt-4 flex flex-wrap gap-2">
            {mode === "refunds" && row.status === "requested" && <button disabled={!!busy || !row.proof_storage_path || Number(fees[row.id] ?? fee) < 0 || Number(fees[row.id] ?? fee) >= gross || (notes[row.id] || "").trim().length < 8} onClick={() => void act(row, "fee_adjusted")} className="rounded-lg bg-[#80602c] px-4 py-2.5 text-[10px] font-bold text-white disabled:opacity-40">{feeVerified ? "Update verified fee" : "Verify fee & calculate net"}</button>}
            {["requested", "under_review"].includes(row.status) && <><button disabled={!!busy || (mode === "refunds" && !feeVerified)} onClick={() => void act(row, "approve")} className="rounded-lg bg-[#1b1b18] px-4 py-2.5 text-[10px] font-bold text-white disabled:opacity-50">Approve</button><button disabled={!!busy} onClick={() => void act(row, "reject")} className="rounded-lg border border-red-200 px-4 py-2.5 text-[10px] font-bold text-red-700 disabled:opacity-50">Reject</button></>}
            {row.status === "approved" && <button disabled={!!busy} onClick={() => void act(row, "processing")} className="rounded-lg border border-[#e8e3d9] px-4 py-2.5 text-[10px] font-bold disabled:opacity-50">Mark processing</button>}
            {[ "approved", "processing" ].includes(row.status) && <button disabled={!!busy || (references[row.id] || "").trim().length < 5} onClick={() => void act(row, "paid")} className="rounded-lg bg-[#80602c] px-4 py-2.5 text-[10px] font-bold text-white disabled:opacity-40">Confirm manual transfer & post ledger</button>}
          </div>}
          {row.status === "paid" && <p className="mt-3 text-[10px] text-emerald-700">Completed · {String(row.provider_reference || "Provider reference recorded")}</p>}
        </article>;
      })}
    </section>
    <button onClick={() => void load()} className="rounded-lg border border-[#e8e3d9] bg-white px-4 py-2.5 text-xs font-bold">Refresh records</button>
  </main>;
}

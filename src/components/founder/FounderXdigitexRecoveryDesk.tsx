"use client";

import { useCallback, useEffect, useState } from "react";

type ExceptionRow = {
  id: string;
  event_key: string;
  provider_reference: string;
  event_type: string;
  processing_status: "dead_lettered" | "rejected";
  attempts: number;
  last_error: string | null;
  received_at: string;
  dead_lettered_at: string | null;
};

export function FounderXdigitexRecoveryDesk() {
  const [rows, setRows] = useState<ExceptionRow[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/founder/xdigitex-recovery", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load recovery exceptions.");
      setRows(data.exceptions || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load recovery exceptions.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function requeue(row: ExceptionRow) {
    setBusy(row.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/founder/xdigitex-recovery", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: row.id, action: "requeue", note: notes[row.id] || "" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Event could not be requeued.");
      setNotice("Event requeued. The secured recovery worker will retry it on its next scheduled run.");
      setNotes(current => ({ ...current, [row.id]: "" }));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Event could not be requeued.");
    } finally {
      setBusy("");
    }
  }

  return <main className="space-y-6">
    <header>
      <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Founder · Finance operations</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">XDigi recovery exceptions</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[#77736b]">Review events that exhausted automatic retries or failed authenticated provider matching. Rejected mismatches are read-only here; investigate them manually before taking any separate financial action.</p>
    </header>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs text-[#898377]">Showing up to 100 latest rejected and dead-lettered events.</p>
      <button type="button" onClick={() => void load()} className="rounded-lg border border-[#e8e3d9] bg-white px-4 py-2 text-xs font-bold">Refresh</button>
    </div>
    {rows.length === 0 ? <div className="rounded-xl border border-[#e8e3d9] bg-white p-6 text-sm text-[#898377]">No XDigi recovery exceptions recorded.</div> : <section className="space-y-3">
      {rows.map(row => <article key={row.id} className="rounded-xl border border-[#e8e3d9] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold">{row.event_type}</p>
            <p className="mt-1 break-all font-mono text-[11px] text-[#6f695e]">{row.provider_reference}</p>
            <p className="mt-1 text-[10px] text-[#a09a8e]">Received {new Date(row.received_at).toLocaleString("en-KE")} · {row.attempts} attempts</p>
          </div>
          <span className={"rounded-full px-3 py-1.5 text-[10px] font-bold capitalize " + (row.processing_status === "dead_lettered" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-800")}>{row.processing_status.replace("_", " ")}</span>
        </div>
        <p className="mt-3 rounded-lg bg-[#f8f6f1] p-3 text-xs leading-5 text-[#625d53]">{row.last_error || "No additional error detail recorded."}</p>
        {row.processing_status === "dead_lettered" && <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
          <label className="text-[10px] font-semibold text-[#77736b]">Founder review note (required)
            <input value={notes[row.id] || ""} onChange={e => setNotes(current => ({ ...current, [row.id]: e.target.value }))} minLength={10} maxLength={500} placeholder="Explain what was checked before retrying this event" className="mt-1.5 h-10 w-full rounded-lg border border-[#e8e3d9] px-3 text-xs"/>
          </label>
          <button type="button" disabled={!!busy || (notes[row.id] || "").trim().length < 10} onClick={() => void requeue(row)} className="self-end rounded-lg bg-[#80602c] px-4 py-3 text-[10px] font-bold text-white disabled:opacity-40">{busy === row.id ? "Requeueing…" : "Requeue after review"}</button>
        </div>}
        {row.processing_status === "rejected" && <p className="mt-3 text-[10px] font-semibold text-red-700">Automatic retry disabled. Confirm the provider statement and transaction details before any manual correction.</p>}
      </article>)}
    </section>}
  </main>;
}

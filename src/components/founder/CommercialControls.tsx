"use client";

import { useEffect, useMemo, useState } from "react";

type Stream = {
  stream_key: string; name: string; category: "b2c" | "b2b" | "b2b2c" | "saas";
  phase: "core" | "growth" | "expansion"; description: string;
  status: "proposed" | "approved" | "active" | "paused"; enabled: boolean;
  requires_founder_approval: boolean; approval_note: string | null; approved_at: string | null;
};
type Event = { id: string; stream_key: string; event_type: string; previous_status: string | null; new_status: string; note: string; created_at: string };
type Fee = { enabled?: boolean; rate_percent?: number; proposed_rate_percent?: number; requires_founder_approval?: boolean };
const phaseLabels = { core: "Core revenue", growth: "Growth revenue", expansion: "Expansion revenue" };
const categoryLabels = { b2c: "Individual learners", b2b: "Organisations", b2b2c: "Partnerships", saas: "Technology licensing" };
const statusTone: Record<string,string> = { proposed: "border-[#e7dfce] bg-[#faf8f3] text-[#75664a]", approved: "border-blue-200 bg-blue-50 text-blue-800", active: "border-emerald-200 bg-emerald-50 text-emerald-800", paused: "border-amber-200 bg-amber-50 text-amber-800" };

export function CommercialControls({ initialStreams, initialEvents, institutionFee }: { initialStreams: Stream[]; initialEvents: Event[]; institutionFee: Fee }) {
  const [streams, setStreams] = useState(initialStreams);
  const [events, setEvents] = useState(initialEvents);
  const [fee] = useState(institutionFee);
  const [notes, setNotes] = useState<Record<string,string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{key:string;ok:boolean;text:string}|null>(null);
  const grouped = useMemo(() => (["core","growth","expansion"] as const).map(phase => ({ phase, items: streams.filter(item => item.phase === phase) })), [streams]);
  const counts = useMemo(() => ({
    proposed: streams.filter(s=>s.status==="proposed").length,
    approved: streams.filter(s=>s.status==="approved").length,
    active: streams.filter(s=>s.enabled).length,
    paused: streams.filter(s=>s.status==="paused").length,
  }), [streams]);

  async function change(stream: Stream, action: "approve"|"activate"|"pause"|"reopen") {
    setBusy(stream.stream_key); setMessage(null);
    try {
      const response = await fetch("/api/founder/commercial-controls", { method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({streamKey:stream.stream_key,action,note:notes[stream.stream_key]||""}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Commercial change failed.");
      setStreams(current=>current.map(item=>item.stream_key===stream.stream_key?result.stream:item));
      setEvents(current=>[{id:crypto.randomUUID(),stream_key:stream.stream_key,event_type:action,previous_status:stream.status,new_status:result.stream.status,note:notes[stream.stream_key]||"",created_at:new Date().toISOString()},...current].slice(0,40));
      setMessage({key:stream.stream_key,ok:true,text:action==="activate"?"Revenue stream activated. Pricing and fees remain separately governed.": "Commercial approval state updated and recorded."});
    } catch(error) {
      setMessage({key:stream.stream_key,ok:false,text:error instanceof Error?error.message:"Unable to update commercial status."});
    } finally { setBusy(null); }
  }

  return <div className="space-y-6">
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {([{label:"Proposed",value:counts.proposed},{label:"Approved",value:counts.approved},{label:"Active",value:counts.active},{label:"Paused",value:counts.paused}]).map(item=><div key={item.label} className="rounded-xl border border-[#e9e5dc] bg-white p-4"><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#888176]">{item.label}</p><p className="mt-2 text-2xl font-semibold text-[#24231e]">{item.value}</p></div>)}
    </section>
    <section className="rounded-2xl border border-[#eadfc8] bg-[#fffaf0] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#98743b]">Institution transaction fee</p><h2 className="mt-1 text-lg font-semibold text-[#292820]">Founder approval required</h2></div><span className="rounded-full border border-amber-200 bg-white px-3 py-1 text-[10px] font-bold text-amber-800">Disabled</span></div>
      <p className="mt-3 text-sm text-[#6f685a]">Current applied rate: {Number(fee.rate_percent ?? 0)}%. Proposed reference rate: {Number(fee.proposed_rate_percent ?? 2)}%. The proposed 2% fee is not approved and cannot be applied to institution transactions.</p>
      <p className="mt-2 text-[11px] text-[#8b806c]">Institution-owned course proceeds remain payable directly to the institution&apos;s configured merchant account. No fee is collected by this control.</p>
    </section>
    {grouped.map(group=><section key={group.phase} className="space-y-3">
      <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">{group.phase}</p><h2 className="mt-1 text-xl font-semibold text-[#292820]">{phaseLabels[group.phase]}</h2></div>
      <div className="grid gap-3 xl:grid-cols-2">
        {group.items.map(stream=><article key={stream.stream_key} className="rounded-xl border border-[#e9e5dc] bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-semibold text-[#292820]">{stream.name}</h3><p className="mt-1 text-[10px] text-[#918a7e]">{categoryLabels[stream.category]}</p></div><span className={"rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase "+statusTone[stream.status]}>{stream.status}</span></div>
          <p className="mt-3 text-xs leading-5 text-[#777166]">{stream.description}</p>
          <p className="mt-3 text-[10px] text-[#8a8377]">{stream.requires_founder_approval?"Founder approval required":"Approval not required"} · {stream.enabled?"Commercially active":"Not commercially active"}</p>
          <label className="mt-4 block text-[10px] font-semibold text-[#625d53]">Founder approval note
            <input value={notes[stream.stream_key]||""} onChange={e=>setNotes(v=>({...v,[stream.stream_key]:e.target.value}))} maxLength={500} placeholder="Reason, scope or approval reference" className="mt-1.5 h-10 w-full rounded-lg border border-[#e8e2d7] bg-[#fbfaf7] px-3 text-xs outline-none focus:border-[#b99a5d]"/>
          </label>
          {message?.key===stream.stream_key&&<p role="status" className={"mt-3 rounded-lg p-2.5 text-[11px] "+(message.ok?"bg-emerald-50 text-emerald-800":"bg-rose-50 text-rose-800")}>{message.text}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {stream.status==="proposed"&&<button disabled={busy!==null} onClick={()=>change(stream,"approve")} className="rounded-lg bg-[#1c1d1e] px-3 py-2 text-[10px] font-bold text-white disabled:opacity-50">{busy===stream.stream_key?"Saving…":"Approve business stream"}</button>}
            {stream.status==="approved"&&<button disabled={busy!==null} onClick={()=>change(stream,"activate")} className="rounded-lg bg-[#245d3a] px-3 py-2 text-[10px] font-bold text-white disabled:opacity-50">{busy===stream.stream_key?"Saving…":"Activate stream"}</button>}
            {stream.status==="active"&&<button disabled={busy!==null} onClick={()=>change(stream,"pause")} className="rounded-lg border border-amber-200 px-3 py-2 text-[10px] font-bold text-amber-800 disabled:opacity-50">Pause stream</button>}
            {stream.status!=="proposed"&&stream.status!=="active"&&<button disabled={busy!==null} onClick={()=>change(stream,"reopen")} className="rounded-lg border border-[#e5dfd3] px-3 py-2 text-[10px] font-bold text-[#625d53] disabled:opacity-50">Return to proposal</button>}
          </div>
        </article>)}
      </div>
    </section>)}
    <details className="group rounded-2xl border border-[#e9e5dc] bg-white p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden"><h2 className="text-base font-semibold text-[#292820]">Recent commercial decisions <span className="text-xs text-[#898377]">({events.length})</span></h2><span className="text-[10px] font-bold text-[#80602c] group-open:hidden">Show</span><span className="hidden text-[10px] font-bold text-[#80602c] group-open:inline">Hide</span></summary>
      {events.length?<div className="mt-3 divide-y divide-[#f0ede7]">{events.slice(0,12).map(event=><div key={event.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-xs font-semibold text-[#403c34]">{streams.find(s=>s.stream_key===event.stream_key)?.name??event.stream_key} · {event.event_type.replaceAll("_"," ")}</p><p className="mt-1 text-[10px] text-[#918a7e]">{event.note||"No note supplied"}</p></div><div className="text-right"><p className="text-[10px] font-semibold">{event.previous_status??"—"} → {event.new_status}</p><time className="text-[9px] text-[#a19a8e]">{new Date(event.created_at).toLocaleString("en-KE")}</time></div></div>)}</div>:<p className="mt-3 text-xs text-[#8b857a]">No commercial decisions recorded.</p>}
    </details>
  </div>;
}

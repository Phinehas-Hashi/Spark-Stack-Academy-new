"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Announcement = { id: string; title: string; body: string; audience: string;
  published_at: string | null; created_at: string };
export function InstitutionAnnouncements({ institutionId, initialItems, canPublish }:
  { institutionId: string; initialItems: Announcement[]; canPublish: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState("institution");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/institution/announcements", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institutionId, title, body, audience }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Announcement could not be published.");
      setTitle(""); setBody(""); setAudience("institution");
      setNotice("Announcement published. Institution members have been notified.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Announcement could not be published.");
    } finally { setBusy(false); }
  }
  return <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,.85fr)]">
    <section className="rounded-2xl border border-[#e9e4da] bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#9b783d]">Institution bulletin</p>
          <h2 className="mt-1 text-lg font-semibold text-[#292a25]">Published notices</h2></div>
        <span className="rounded-full bg-[#f4f1e9] px-3 py-1 text-[10px] font-semibold text-[#77694f]">{initialItems.length} notices</span>
      </div>
      {initialItems.length ? <div className="mt-5 space-y-3">{initialItems.map(item =>
        <article key={item.id} className="rounded-xl border border-[#eeeae2] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#33342d]">{item.title}</h3>
            <span className="rounded-full bg-[#f4f1e9] px-2.5 py-1 text-[9px] font-bold capitalize text-[#77694f]">{item.audience === "institution" ? "All members" : item.audience}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-[#77736b]">{item.body}</p>
          <p className="mt-3 text-[10px] text-[#99948a]">{item.published_at ? new Date(item.published_at).toLocaleString("en-KE") : "Not published"}</p>
        </article>)}</div> :
        <div className="mt-5 rounded-xl border border-dashed border-[#d9cfbb] bg-[#fbfaf7] p-8 text-center">
          <p className="text-sm font-semibold text-[#4d473c]">No notices published</p>
          <p className="mt-2 text-xs text-[#888176]">Official institution updates will appear here.</p>
        </div>}
    </section>
    {canPublish ? <form onSubmit={submit} className="h-fit rounded-2xl border border-[#e9e4da] bg-white p-5 sm:p-6">
      <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#9b783d]">Communications</p>
      <h2 className="mt-1 text-lg font-semibold text-[#292a25]">Publish an update</h2>
      <p className="mt-2 text-xs leading-5 text-[#77736b]">Notices are tied to this institution and sent to the selected active members.</p>
      <div className="mt-4 space-y-3">
        <label className="block text-xs font-semibold text-[#5e5a51]">Announcement title
          <input required minLength={3} maxLength={140} value={title} onChange={e=>setTitle(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#e3dccf] px-3 py-3 text-sm outline-none focus:border-[#b28c4d]"/>
        </label>
        <label className="block text-xs font-semibold text-[#5e5a51]">Message
          <textarea required minLength={5} maxLength={5000} rows={6} value={body} onChange={e=>setBody(e.target.value)}
            className="mt-1.5 w-full resize-y rounded-lg border border-[#e3dccf] px-3 py-3 text-sm outline-none focus:border-[#b28c4d]"/>
        </label>
        <label className="block text-xs font-semibold text-[#5e5a51]">Audience
          <select value={audience} onChange={e=>setAudience(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#e3dccf] bg-white px-3 py-3 text-sm">
            <option value="institution">All active institution members</option>
            <option value="students">Institution students</option>
          </select>
        </label>
        <button disabled={busy} className="w-full rounded-lg bg-[#292a25] px-4 py-3 text-xs font-semibold text-white disabled:opacity-50">
          {busy ? "Publishing…" : "Publish announcement"}
        </button>
      </div>
      {error && <p role="alert" className="mt-3 text-xs text-[#a33d31]">{error}</p>}
      {notice && <p role="status" className="mt-3 text-xs text-[#39714a]">{notice}</p>}
    </form> : <div className="h-fit rounded-2xl border border-[#e9e4da] bg-[#faf9f6] p-5">
      <p className="text-sm font-semibold text-[#34352e]">Publishing access restricted</p>
      <p className="mt-2 text-xs leading-5 text-[#77736b]">Your current institution role can review notices but cannot publish them. Contact an owner or authorised administrator.</p>
    </div>}
  </div>;
}

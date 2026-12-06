"use client";

import { useEffect, useState } from "react";
import { AcademyConfirmDialog } from "@/components/ui/academy-overlay";

type SocialLink = { label: string; url: string };
type Profile = {
  academyName: string; legalName: string; tagline: string; shortDescription: string;
  about: string; mission: string; vision: string; history: string;
  supportEmail: string; phone: string; website: string; physicalAddress: string; country: string;
  logoPath: string; sealPath: string; socialLinks: SocialLink[];
  visibility: Record<string, boolean>;
};
const initial: Profile = {
  academyName: "Spark Stack Academy", legalName: "Spark Stack International Tech Firm",
  tagline: "Learn. Connect. Build. Work. Pay. Launch.",
  shortDescription: "A connected learning ecosystem for learners, educators and institutions.",
  about: "Spark Stack Academy brings learners, educators and institutions into one connected environment for skills development, teaching and measurable progress.",
  mission: "", vision: "", history: "", supportEmail: "", phone: "", website: "", physicalAddress: "",
  country: "Kenya", logoPath: "/brand/academy-mark.svg", sealPath: "/brand/academy-seal.svg",
  socialLinks: [], visibility: { about: true, mission: true, vision: true, history: false, supportEmail: true, phone: false, website: true, physicalAddress: false, socialLinks: true }
};
const inputClass = "mt-2 w-full rounded-lg border border-[#e5e0d5] bg-white px-3 py-3 text-sm text-[#292a24] outline-none transition focus:border-[#ad8b50]";
const labelClass = "block text-xs font-semibold text-[#4c4b43]";

export function AcademyProfileEditor() {
  const [draft, setDraft] = useState<Profile>(initial);
  const [published, setPublished] = useState<Profile | null>(null);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/founder/academy-profile", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Academy profile could not be loaded.");
      setDraft({ ...initial, ...result.draft, visibility: { ...initial.visibility, ...(result.draft?.visibility || {}) } });
      setPublished(result.published ? { ...initial, ...result.published, visibility: { ...initial.visibility, ...(result.published.visibility || {}) } } : null);
      setPublishedAt(result.publishedAt || null);
    } catch (e) { setError(e instanceof Error ? e.message : "Academy profile could not be loaded."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }
  function updateVisibility(key: string, value: boolean) {
    setDraft(current => ({ ...current, visibility: { ...current.visibility, [key]: value } }));
  }
  async function saveDraft() {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/founder/academy-profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draft }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Draft could not be saved.");
      setNotice(result.message || "Draft saved.");
    } catch (e) { setError(e instanceof Error ? e.message : "Draft could not be saved."); }
    finally { setBusy(false); }
  }
  async function publish() {
    setBusy(true); setError(""); setNotice("");
    try {
      const saved = await fetch("/api/founder/academy-profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draft }) });
      const savedResult = await saved.json();
      if (!saved.ok) throw new Error(savedResult.error || "Draft could not be saved.");
      const response = await fetch("/api/founder/academy-profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "publish" }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Profile could not be published.");
      setPublished({ ...draft, socialLinks: [...draft.socialLinks], visibility: { ...draft.visibility } });
      setPublishedAt(new Date().toISOString());
      setNotice("The Academy profile is now published.");
    } catch (e) { setError(e instanceof Error ? e.message : "Profile could not be published."); }
    finally { setBusy(false); }
  }
  function updateSocial(index: number, key: keyof SocialLink, value: string) {
    setDraft(current => ({ ...current, socialLinks: current.socialLinks.map((item, i) => i === index ? { ...item, [key]: value } : item) }));
  }

  if (loading) return <main className="rounded-2xl border border-[#e9e5dc] bg-white p-8 text-sm text-[#77736b]">Loading Academy profile…</main>;

  return <main className="space-y-6">
    <section className="rounded-2xl border border-[#e9e5dc] bg-white p-6 sm:p-8">
      <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">Founder OS · Platform identity</p>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-3xl font-semibold">Academy Setup</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#77736b]">Manage the official Academy identity and the information shown on public Academy surfaces. Draft edits stay private until you publish them.</p></div>
        <span className={published ? "rounded-full bg-[#e9f3eb] px-3 py-2 text-[10px] font-bold text-[#326344]" : "rounded-full bg-[#f5f0e5] px-3 py-2 text-[10px] font-bold text-[#866b3d]"}>{published ? "PUBLIC PROFILE LIVE" : "NOT YET PUBLISHED"}</span>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-[#f8f7f3] p-4"><p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#9a7840]">Draft</p><p className="mt-2 text-sm font-semibold">Private working copy</p></div>
        <div className="rounded-xl bg-[#f8f7f3] p-4"><p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#9a7840]">Published</p><p className="mt-2 text-sm font-semibold">{published ? "Public version available" : "No published version"}</p></div>
        <div className="rounded-xl bg-[#f8f7f3] p-4"><p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#9a7840]">Last publication</p><p className="mt-2 text-sm font-semibold">{publishedAt ? new Date(publishedAt).toLocaleString() : "Not published"}</p></div>
      </div>
    </section>

    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-[#d7e6d9] bg-[#f1f7f1] p-3 text-sm text-[#315e3a]">{notice}</p>}

    <section className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7">
      <div className="mb-6"><h2 className="text-lg font-semibold">Official identity</h2><p className="mt-1 text-xs text-[#77736b]">The existing Academy mark and seal are retained.</p></div>
      <div className="mb-6 flex flex-wrap items-center gap-5 rounded-xl bg-[#f8f7f3] p-4">
        <div className="flex items-center gap-3"><img src="/brand/academy-mark.svg" alt="Academy mark" className="h-14 w-14"/><div><p className="text-xs font-semibold">Academy mark</p><p className="mt-1 text-[10px] text-[#888176]">/brand/academy-mark.svg</p></div></div>
        <div className="flex items-center gap-3"><img src="/brand/academy-seal.svg" alt="Academy seal" className="h-14 w-14"/><div><p className="text-xs font-semibold">Academy seal</p><p className="mt-1 text-[10px] text-[#888176]">/brand/academy-seal.svg</p></div></div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <label className={labelClass}>Academy display name<input className={inputClass} maxLength={100} value={draft.academyName} onChange={e=>update("academyName",e.target.value)}/></label>
        <label className={labelClass}>Legal operating entity<input className={inputClass} maxLength={140} value={draft.legalName} onChange={e=>update("legalName",e.target.value)}/></label>
        <label className={labelClass}>Public tagline<input className={inputClass} maxLength={140} value={draft.tagline} onChange={e=>update("tagline",e.target.value)}/></label>
        <label className={labelClass}>Country<input className={inputClass} maxLength={80} value={draft.country} onChange={e=>update("country",e.target.value)}/></label>
      </div>
      <label className={labelClass+" mt-5"}>Short public description<textarea className={inputClass} rows={3} maxLength={300} value={draft.shortDescription} onChange={e=>update("shortDescription",e.target.value)}/></label>
    </section>

    <section className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7">
      <h2 className="text-lg font-semibold">Academy story</h2><p className="mt-1 text-xs text-[#77736b]">These details can be displayed on the public Academy profile.</p>
      <div className="mt-5 grid gap-5">
        <label className={labelClass}>About the Academy<textarea className={inputClass} rows={4} maxLength={3000} value={draft.about} onChange={e=>update("about",e.target.value)}/></label>
        <div className="grid gap-5 md:grid-cols-2">
          <label className={labelClass}>Mission<textarea className={inputClass} rows={3} maxLength={1200} value={draft.mission} onChange={e=>update("mission",e.target.value)}/></label>
          <label className={labelClass}>Vision<textarea className={inputClass} rows={3} maxLength={1200} value={draft.vision} onChange={e=>update("vision",e.target.value)}/></label>
        </div>
        <label className={labelClass}>Institutional history<textarea className={inputClass} rows={4} maxLength={3000} value={draft.history} onChange={e=>update("history",e.target.value)}/></label>
      </div>
    </section>

    <section className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7">
      <h2 className="text-lg font-semibold">Official contact information</h2>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <label className={labelClass}>Support email<input type="email" className={inputClass} maxLength={180} value={draft.supportEmail} onChange={e=>update("supportEmail",e.target.value)}/></label>
        <label className={labelClass}>Telephone<input type="tel" className={inputClass} maxLength={50} value={draft.phone} onChange={e=>update("phone",e.target.value)}/></label>
        <label className={labelClass}>Website<input type="url" className={inputClass} maxLength={220} placeholder="https://" value={draft.website} onChange={e=>update("website",e.target.value)}/></label>
        <label className={labelClass}>Physical address<input className={inputClass} maxLength={300} value={draft.physicalAddress} onChange={e=>update("physicalAddress",e.target.value)}/></label>
      </div>
    </section>

    <section className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Official social links</h2><p className="mt-1 text-xs text-[#77736b]">Add up to eight public channels.</p></div><button type="button" disabled={draft.socialLinks.length>=8} onClick={()=>update("socialLinks",[...draft.socialLinks,{label:"",url:""}])} className="rounded-lg border border-[#d8cbb1] px-4 py-2 text-xs font-bold text-[#765b2d] disabled:opacity-40">Add link</button></div>
      <div className="mt-4 space-y-3">{draft.socialLinks.map((link,index)=><div key={index} className="grid gap-3 rounded-xl bg-[#f8f7f3] p-3 sm:grid-cols-[.7fr_1.3fr_auto]"><input aria-label="Social platform name" className={inputClass+" mt-0"} placeholder="Platform name" maxLength={40} value={link.label} onChange={e=>updateSocial(index,"label",e.target.value)}/><input aria-label="Social profile URL" type="url" className={inputClass+" mt-0"} placeholder="https://" value={link.url} onChange={e=>updateSocial(index,"url",e.target.value)}/><button type="button" onClick={()=>update("socialLinks",draft.socialLinks.filter((_,i)=>i!==index))} className="px-3 text-xs font-semibold text-[#9b4b42]">Remove</button></div>)}</div>
    </section>

    <section className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7">
      <h2 className="text-lg font-semibold">Public visibility</h2><p className="mt-1 text-xs text-[#77736b]">Choose which optional information is visible after publication.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">{[
        ["about","About the Academy"],["mission","Mission"],["vision","Vision"],["history","Institutional history"],
        ["supportEmail","Support email"],["phone","Telephone"],["website","Website"],["physicalAddress","Physical address"],["socialLinks","Social links"]
      ].map(([key,label])=><label key={key} className="flex items-center gap-3 rounded-lg border border-[#eeeae2] p-3 text-xs font-medium text-[#4c4b43]"><input type="checkbox" checked={!!draft.visibility[key]} onChange={e=>updateVisibility(key,e.target.checked)} className="h-4 w-4 accent-[#987638]"/>{label}</label>)}</div>
    </section>

    {preview && <section className="rounded-2xl border border-[#d9cfba] bg-[#fbfaf7] p-6 sm:p-8"><p className="text-[9px] font-extrabold tracking-[.2em] text-[#987638]">PRIVATE DRAFT PREVIEW</p><div className="mt-4 flex items-center gap-3"><img src={draft.logoPath} alt="" className="h-12 w-12"/><div><h2 className="text-xl font-semibold">{draft.academyName}</h2><p className="mt-1 text-xs text-[#77736b]">{draft.legalName}</p></div></div><p className="mt-5 text-sm leading-7 text-[#5f6058]">{draft.shortDescription}</p>{draft.visibility.about&&draft.about&&<p className="mt-4 text-sm leading-7 text-[#5f6058]">{draft.about}</p>}<div className="mt-5 grid gap-3 sm:grid-cols-2">{draft.visibility.mission&&draft.mission&&<div><p className="text-[9px] font-bold uppercase tracking-wider text-[#987638]">Mission</p><p className="mt-2 text-sm leading-6">{draft.mission}</p></div>}{draft.visibility.vision&&draft.vision&&<div><p className="text-[9px] font-bold uppercase tracking-wider text-[#987638]">Vision</p><p className="mt-2 text-sm leading-6">{draft.vision}</p></div>}</div><p className="mt-6 text-xs font-semibold text-[#8a6c38]">{draft.tagline}</p></section>}

    <section className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5e0d5] bg-white/95 p-3 shadow-lg backdrop-blur">
      <button type="button" onClick={()=>setPreview(v=>!v)} className="rounded-lg border border-[#ded6c6] px-4 py-3 text-xs font-bold text-[#5b5549]">{preview ? "Hide preview" : "Preview draft"}</button>
      <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={saveDraft} className="rounded-lg border border-[#cfc3ab] px-5 py-3 text-xs font-bold text-[#5b5549] disabled:opacity-50">{busy ? "Saving…" : "Save draft"}</button><button type="button" disabled={busy} onClick={()=>setPublishConfirmOpen(true)} className="rounded-lg bg-[#1b1d18] px-5 py-3 text-xs font-bold text-[#f4e6c6] disabled:opacity-50">{busy ? "Publishing…" : published ? "Update public profile" : "Publish profile"}</button></div>
    </section>
    <AcademyConfirmDialog open={publishConfirmOpen} onClose={()=>!busy&&setPublishConfirmOpen(false)} onConfirm={()=>{setPublishConfirmOpen(false);void publish();}}
      title={published ? "Publish profile updates?" : "Publish the Academy profile?"}
      description="This will make the current Academy identity and enabled public information visible on public Academy surfaces. Review the draft and visibility settings before continuing."
      confirmLabel={published ? "Publish updates" : "Publish profile"} busy={busy} tone="neutral"/>
  </main>;
}

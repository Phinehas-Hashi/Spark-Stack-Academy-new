"use client";

import {useCallback,useEffect,useMemo,useState} from "react";
import {AcademyConfirmDialog,AcademyOverlay} from "@/components/ui/academy-overlay";
import { SparkVerifiedOperations } from "@/components/founder/SparkVerifiedOperations";

type Evidence={
 id:string;document_type:string;original_filename:string;mime_type:string;
 size_bytes:number;upload_status:string;review_status:string;uploaded_at:string|null;
};
type Application={
 id:string;subject_type:"profile"|"institution";subject_role:string;status:string;
 applicant_statement:string;submitted_at:string|null;decided_at:string|null;
 applicant:{id:string;full_name:string;email:string;role:string;account_status:string}|null;
 institution:{id:string;name:string;legal_name:string|null;registration_number:string|null;application_status:string}|null;
 evidence:Evidence[];
};
type Decision="approved"|"rejected"|"more_information_required";
const filters=[["pending","Pending"],["needs_information","Needs information"],["approved","Approved"],["rejected","Rejected"],["all","All applications"]] as const;
const label=(value:string)=>value.replaceAll("_"," ").replace(/\b\w/g,char=>char.toUpperCase());
const dateLabel=(value:string|null)=>value?new Date(value).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"}):"Not submitted";
const sizeLabel=(bytes:number)=>bytes>=1024*1024?(bytes/1024/1024).toFixed(1)+" MB":Math.max(1,Math.round(bytes/1024))+" KB";

export function FounderVerificationCentre(){
 const [applications,setApplications]=useState<Application[]>([]);
 const [filter,setFilter]=useState<string>("pending");
 const [selected,setSelected]=useState<Application|null>(null);
 const [decision,setDecision]=useState<Decision>("approved");
 const [reason,setReason]=useState("");
 const [confirmOpen,setConfirmOpen]=useState(false);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [previewBusy,setPreviewBusy]=useState<string|null>(null);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const response=await fetch("/api/founder/verification?status=all",{credentials:"same-origin",cache:"no-store"});
   const data=await response.json() as {applications?:Application[];error?:string};
   if(!response.ok)throw new Error(data.error||"Verification applications could not be loaded.");
   setApplications(data.applications??[]);
  }catch(e){setError(e instanceof Error?e.message:"Verification queue unavailable.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);

 const counts=useMemo(()=>({
  pending:applications.filter(x=>x.status==="pending").length,
  needs:applications.filter(x=>x.status==="needs_information").length,
  approved:applications.filter(x=>x.status==="approved").length,
  rejected:applications.filter(x=>x.status==="rejected").length,
 }),[applications]);
 const visible=filter==="all"?applications:applications.filter(x=>x.status===filter);

 function openReview(application:Application){
  setSelected(application);setReason("");setDecision("approved");setNotice("");setError("");
 }
 function requestDecision(next:Decision){
  if(next!=="approved"&&reason.trim().length<10){setError("Provide at least 10 characters explaining this decision.");return;}
  setDecision(next);setError("");setConfirmOpen(true);
 }

 async function submitDecision(){
  if(!selected)return;
  setBusy(true);setError("");
  try{
   const response=await fetch("/api/founder/verification",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({applicationId:selected.id,decision,reason:reason.trim()})});
   const data=await response.json() as {ok?:boolean;status?:string;error?:string};
   if(!response.ok)throw new Error(data.error||"The decision could not be saved.");
   setConfirmOpen(false);setSelected(null);
   setNotice(decision==="approved"?"Basic Verified has been granted for 12 months.":decision==="rejected"?"The application was rejected.":"The applicant has been asked for more information.");
   await load();
  }catch(e){setError(e instanceof Error?e.message:"The decision could not be saved.");setConfirmOpen(false);}
  finally{setBusy(false);}
 }

 async function openEvidence(item:Evidence){
  const popup=window.open("about:blank","_blank");
  if(!popup){setError("Allow pop-ups to open the secure evidence document.");return;}
  popup.opener=null;
  setPreviewBusy(item.id);setError("");
  try{
   const response=await fetch("/api/founder/verification/evidence?evidenceId="+encodeURIComponent(item.id),{credentials:"same-origin",cache:"no-store"});
   const data=await response.json() as {url?:string;error?:string};
   if(!response.ok||!data.url)throw new Error(data.error||"Secure evidence access failed.");
   popup.location.replace(data.url);
  }catch(e){popup.close();setError(e instanceof Error?e.message:"The evidence document could not be opened.");}
  finally{setPreviewBusy(null);}
 }

 return <main className="space-y-6">
  <section className="relative overflow-hidden rounded-2xl bg-[#191a1b] px-6 py-7 text-white sm:px-8">
   <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border border-[#d9bc7b]/15"/>
   <p className="text-[10px] font-extrabold uppercase tracking-[.24em] text-[#dfc17e]">Identity & credibility programme</p>
   <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-end">
    <div><h1 className="text-3xl font-semibold tracking-tight">Spark Verified</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">Review evidence, issue annual Basic Verified status and maintain the Academy&apos;s verification record. Approval authority is reserved for the Founder.</p></div>
    <span className="rounded-full border border-[#d9bc7b]/25 bg-[#d9bc7b]/10 px-3 py-2 text-[10px] font-bold uppercase tracking-[.12em] text-[#e7d3a5]">Founder review authority</span>
   </div>
  </section>

  <SparkVerifiedOperations />

  <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   {[["Awaiting review",counts.pending,"text-[#98713a]"],["Needs information",counts.needs,"text-[#50739b]"],["Approved",counts.approved,"text-[#3d8058]"],["Rejected",counts.rejected,"text-[#a34d42]"]].map(([title,value,color])=><article key={String(title)} className="rounded-xl border border-[#e9e5dc] bg-white p-4"><p className="text-[11px] font-semibold text-[#888276]">{title}</p><p className={"mt-2 text-3xl font-semibold "+color}>{value}</p></article>)}
  </section>

  {notice&&<div role="status" className="rounded-lg border border-[#d8e9dc] bg-[#f3faf4] px-4 py-3 text-xs text-[#356846]">{notice}</div>}
  {error&&<div role="alert" className="rounded-lg border border-[#ecd8d3] bg-[#fff6f4] px-4 py-3 text-xs text-[#98473d]">{error}</div>}

  <section className="overflow-hidden rounded-xl border border-[#e9e5dc] bg-white">
   <div className="flex flex-col gap-4 border-b border-[#eee9e0] p-5 sm:flex-row sm:items-center sm:justify-between">
    <div><h2 className="text-base font-bold text-[#282720]">Verification applications</h2><p className="mt-1 text-[11px] text-[#8e887d]">Only submitted applications appear in this queue. Drafts remain private to applicants.</p></div>
    <button type="button" onClick={()=>void load()} disabled={loading} className="rounded-lg border border-[#e5dfd3] px-3 py-2 text-[11px] font-semibold text-[#625d53] hover:bg-[#faf8f3] disabled:opacity-50">{loading?"Refreshing…":"Refresh queue"}</button>
   </div>
   <div className="flex gap-2 overflow-x-auto border-b border-[#f0ede7] px-4 py-3">
    {filters.map(([value,title])=><button key={value} type="button" onClick={()=>setFilter(value)} className={"shrink-0 rounded-full px-3 py-2 text-[10px] font-bold transition "+(filter===value?"bg-[#292a25] text-white":"bg-[#f6f4ef] text-[#746e62] hover:bg-[#eee9df]")}>{title}</button>)}
   </div>
   {loading?<div className="p-10 text-center text-xs text-[#8e887d]">Loading verification queue…</div>
   :visible.length===0?<div className="p-10 text-center"><p className="text-sm font-semibold text-[#4b473f]">No applications in this view</p><p className="mt-2 text-xs text-[#989286]">New submissions will appear here after applicants upload and submit their evidence.</p></div>
   :<div className="divide-y divide-[#f0ede7]">{visible.map(application=><article key={application.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0">
     <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#f6f1e6] px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#896a35]">{label(application.subject_role)}</span><span className={"rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide "+(application.status==="pending"?"bg-[#fff4e4] text-[#936b32]":application.status==="approved"?"bg-[#edf6ef] text-[#39714a]":application.status==="rejected"?"bg-[#faeeeb] text-[#9e4c40]":"bg-[#edf3f8] text-[#4e6e8f]")}>{label(application.status)}</span></div>
     <h3 className="mt-3 truncate text-sm font-bold text-[#302e28]">{application.subject_type==="institution"?application.institution?.name||"Institution application":application.applicant?.full_name||"Applicant"}</h3>
     <p className="mt-1 truncate text-[11px] text-[#8b857a]">{application.applicant?.email||"Applicant email unavailable"} · Submitted {dateLabel(application.submitted_at)}</p>
     <p className="mt-2 text-[10px] text-[#aaa397]">{application.evidence.length} evidence document{application.evidence.length===1?"":"s"} · Account {label(application.applicant?.account_status||"unknown")}</p>
    </div>
    <button type="button" onClick={()=>openReview(application)} className="shrink-0 rounded-lg bg-[#252621] px-4 py-2.5 text-[11px] font-bold text-white hover:bg-[#414239]">Review application</button>
   </article>)}</div>}
  </section>

  <AcademyOverlay open={!!selected} onClose={()=>setSelected(null)} title="Verification application review" description="Review the applicant identity and submitted evidence before recording a decision." variant="drawer" size="lg">
   {selected&&<div className="space-y-5">
    <div className="rounded-xl border border-[#e9e3d8] bg-[#faf8f2] p-4">
     <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold uppercase text-[#896a35]">{label(selected.subject_role)}</span><span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-bold uppercase text-[#70695d]">{label(selected.status)}</span></div>
     <h3 className="mt-3 text-lg font-bold text-[#292820]">{selected.subject_type==="institution"?selected.institution?.name:selected.applicant?.full_name}</h3>
     <p className="mt-1 text-xs text-[#777166]">{selected.applicant?.email}</p>
     {selected.subject_type==="institution"&&<div className="mt-4 grid gap-2 text-xs text-[#6f695e]"><p>Legal name: <strong>{selected.institution?.legal_name||"Not provided"}</strong></p><p>Registration number: <strong>{selected.institution?.registration_number||"Not provided"}</strong></p><p>Institution approval status: <strong>{label(selected.institution?.application_status||"unknown")}</strong></p></div>}
     <p className="mt-4 text-[10px] text-[#918a7d]">Submitted {dateLabel(selected.submitted_at)}</p>
    </div>

    <section><h4 className="text-xs font-bold text-[#39362f]">Applicant statement</h4><p className="mt-2 whitespace-pre-wrap rounded-lg border border-[#eee9e0] bg-white p-3 text-xs leading-6 text-[#716b60]">{selected.applicant_statement||"No statement supplied."}</p></section>

    <section><div className="flex items-center justify-between"><h4 className="text-xs font-bold text-[#39362f]">Supporting evidence</h4><span className="text-[10px] text-[#989185]">{selected.evidence.length} files</span></div>
     <div className="mt-2 space-y-2">{selected.evidence.map(item=><div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#eee9e0] p-3">
      <div className="min-w-0"><p className="truncate text-xs font-semibold text-[#4a463e]">{item.original_filename}</p><p className="mt-1 text-[10px] text-[#999286]">{label(item.document_type)} · {sizeLabel(item.size_bytes)} · {label(item.upload_status)}</p></div>
      <button type="button" onClick={()=>void openEvidence(item)} disabled={previewBusy===item.id||item.upload_status!=="uploaded"} className="shrink-0 rounded-md border border-[#e6dfd2] px-3 py-2 text-[10px] font-bold text-[#71603f] hover:bg-[#faf7ef] disabled:opacity-50">{previewBusy===item.id?"Opening…":"Open securely"}</button>
     </div>)}</div>
    </section>

    {["pending","needs_information"].includes(selected.status)&&<section className="border-t border-[#eee9e0] pt-5">
     <label className="block text-xs font-bold text-[#39362f]" htmlFor="verification-review-reason">Decision notes / information requested</label>
     <textarea id="verification-review-reason" value={reason} onChange={event=>setReason(event.target.value)} rows={3} maxLength={1000} placeholder="Required for rejection or a request for more information. Minimum 10 characters." className="mt-2 w-full rounded-lg border border-[#e4ded2] bg-white px-3 py-2.5 text-xs text-[#3b3831] outline-none focus:border-[#b18c4e]"/>
     <div className="mt-4 grid gap-2 sm:grid-cols-3">
      <button type="button" onClick={()=>requestDecision("approved")} className="rounded-lg bg-[#2e6943] px-3 py-2.5 text-[10px] font-bold text-white hover:bg-[#245538]">Approve</button>
      <button type="button" onClick={()=>requestDecision("more_information_required")} className="rounded-lg border border-[#d9c79f] bg-[#fbf7ed] px-3 py-2.5 text-[10px] font-bold text-[#86682f] hover:bg-[#f5efdf]">Request information</button>
      <button type="button" onClick={()=>requestDecision("rejected")} className="rounded-lg border border-[#e8d3cf] bg-[#fff6f4] px-3 py-2.5 text-[10px] font-bold text-[#98473d] hover:bg-[#fbeae6]">Reject</button>
     </div>
    </section>}
   </div>}
  </AcademyOverlay>

  <AcademyConfirmDialog open={confirmOpen} onClose={()=>setConfirmOpen(false)} onConfirm={()=>void submitDecision()} busy={busy}
   title={decision==="approved"?"Approve Basic Verified?":decision==="rejected"?"Reject this application?":"Request more information?"}
   description={decision==="approved"?"This grants the subject Basic Verified status for 12 months. The approval will be recorded in the audit log.":decision==="rejected"?"The application will be rejected. The applicant will need to address the recorded reason before applying again.":"The application will return to the applicant for additional evidence or clarification."}
   confirmLabel={decision==="approved"?"Approve verification":decision==="rejected"?"Reject application":"Request information"}
   tone={decision==="rejected"?"danger":"neutral"}/>
 </main>;
}

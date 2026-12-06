"use client";
import {useCallback,useEffect,useState,type FormEvent} from "react";
import {SparkVerifiedBadge} from "@/components/verification/SparkVerifiedBadge";
import { SparkVerifiedPlusCheckout } from "@/components/verification/SparkVerifiedPlusCheckout";
import type {VerificationPublicState} from "@/lib/verification/types";

type Role="student"|"instructor"|"institution";
type DocType="identity_document"|"institution_registration"|"teaching_credential"|"enrolment_evidence"|"authorisation_document"|"supporting_document";
type Draft={type:DocType;file:File|null};
type Evidence={original_filename:string;mime_type:string;size_bytes:number;upload_status:string};
type App={id:string;status:string;applicant_statement:string;submitted_at:string|null;evidence:Evidence[];latestReview?:{decision:string;reason:string;created_at:string}|null};
type RecordRow={subject_institution_id?:string;subject_role:string;status:string;internally_assigned?:boolean;expires_at:string|null;plusExpiresAt?:string|null};
const choices:Record<Role,{value:DocType;label:string}[]> = {
 student:[{value:"identity_document",label:"Identity document"},{value:"enrolment_evidence",label:"Enrolment evidence"},{value:"supporting_document",label:"Supporting document"}],
 instructor:[{value:"identity_document",label:"Identity document"},{value:"teaching_credential",label:"Teaching credential"},{value:"supporting_document",label:"Supporting document"}],
 institution:[{value:"institution_registration",label:"Registration document"},{value:"authorisation_document",label:"Authorised representative"},{value:"supporting_document",label:"Supporting document"}],
};
const cleanName=(value:string)=>value.replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,180)||"evidence";
const pretty=(value:string)=>value.replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());

export function SparkVerificationApplication({role,institutionId,accountName}:{role:Role;institutionId?:string;accountName?:string}){
 const [apps,setApps]=useState<App[]>([]);
 const [verification,setVerification]=useState<VerificationPublicState|null>(null);
 const [statement,setStatement]=useState("");
 const [drafts,setDrafts]=useState<Draft[]>([{type:choices[role][0].value,file:null}]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const [a,s]=await Promise.all([
    fetch("/api/verification/applications",{credentials:"same-origin",cache:"no-store"}),
    fetch("/api/verification/status",{credentials:"same-origin",cache:"no-store"}),
   ]);
   const ad=await a.json() as {applications?:App[];error?:string};
   const sd=await s.json() as {profileVerification:RecordRow|null;institutionVerifications:RecordRow[];error?:string};
   if(!a.ok||!s.ok)throw new Error(ad.error||sd.error||"Verification information could not be loaded.");
   setApps(ad.applications??[]);
   const record=role==="institution"?sd.institutionVerifications?.find(x=>x.subject_institution_id===institutionId):sd.profileVerification;
   setVerification(record?{role,status:record.status as VerificationPublicState["status"],basicExpiresAt:record.expires_at,plusExpiresAt:record.plusExpiresAt??null,internallyAssigned:record.internally_assigned??false}:null);
   const active=(ad.applications??[]).find(x=>["draft","pending","needs_information"].includes(x.status));
   if(active)setStatement(active.applicant_statement||"");
  }catch(e){setError(e instanceof Error?e.message:"Verification information is unavailable.");}
  finally{setLoading(false);}
 },[institutionId,role]);
 useEffect(()=>{void load();},[load]);

 const active=apps.find(x=>["draft","pending","needs_information"].includes(x.status))??null;
 const verified=!!verification&&verification.status==="verified"&&!!verification.basicExpiresAt&&Date.parse(verification.basicExpiresAt)>Date.now();
 const renewalWindow=verified&&!!verification?.basicExpiresAt&&Date.parse(verification.basicExpiresAt)<=Date.now()+30*24*60*60*1000;
 const updateDraft=(index:number,patch:Partial<Draft>)=>setDrafts(old=>old.map((item,i)=>i===index?{...item,...patch}:item));

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   const chosen=drafts.filter(x=>x.file);
   if(!chosen.length)throw new Error("Attach at least one supporting document.");
   if(drafts.some(x=>!x.file))throw new Error("Choose a file for each row or remove the empty row.");
   if(chosen.some(x=>x.file!.size>4*1024*1024))throw new Error("Each document must be 4 MB or smaller.");

   let id=active?.id;
   if(id){
    const response=await fetch("/api/verification/applications",{method:"PATCH",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({applicationId:id,statement})});
    const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||"The application could not be updated.");
   }else{
    const response=await fetch("/api/verification/applications",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({role,institutionId,statement})});
    const data=await response.json() as {applicationId?:string;error?:string};if(!response.ok||!data.applicationId)throw new Error(data.error||"The application could not be created.");id=data.applicationId;
   }

   for(const item of chosen){
    const file=item.file!;
    const exists=active?.evidence.some(e=>e.upload_status==="uploaded"&&e.original_filename===cleanName(file.name)&&e.size_bytes===file.size&&e.mime_type===file.type);
    if(exists)continue;
    const form=new FormData();form.set("applicationId",id!);form.set("documentType",item.type);form.set("file",file);
    const response=await fetch("/api/verification/applications/evidence",{method:"POST",credentials:"same-origin",body:form});
    const data=await response.json() as {error?:string};if(!response.ok)throw new Error(data.error||"A document could not be uploaded.");
   }

   const complete=await fetch("/api/verification/applications/complete",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({applicationId:id})});
   const result=await complete.json() as {error?:string};if(!complete.ok)throw new Error(result.error||"The application could not be submitted.");
   setNotice("Your application has been submitted for Founder review.");
   setDrafts([{type:choices[role][0].value,file:null}]);
   await load();
  }catch(e){setError(e instanceof Error?e.message:"The application could not be submitted.");await load();}
  finally{setBusy(false);}
 }

 const latest=apps[0];
 const pending=active?.status==="pending";
 return <main className="space-y-6">
  <section className="rounded-2xl bg-[#191a1b] px-6 py-7 text-white sm:px-8">
   <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#dfc17e]">Spark Stack Academy · identity programme</p>
   <h1 className="mt-3 text-3xl font-semibold">Spark Verified</h1>
   <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">Confirm your {role==="institution"?"institution":"professional or learner"} identity. Basic verification is free and reviewed by the Founder.</p>
   {accountName&&<p className="mt-3 text-xs font-semibold text-[#e5d2a6]">{accountName}</p>}
  </section>
  {notice&&<p role="status" className="rounded-lg border border-[#d8e9dc] bg-[#f3faf4] p-3 text-xs text-[#356846]">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg border border-[#ecd8d3] bg-[#fff6f4] p-3 text-xs text-[#98473d]">{error}</p>}
  <section className="rounded-xl border border-[#e9e5dc] bg-white p-5 sm:p-6">
   <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Free · annual renewal</p><h2 className="mt-2 text-lg font-bold text-[#292820]">Your verification</h2></div>
    {verified&&verification?<SparkVerifiedBadge verification={verification} size="md" showRole/>:<span className="rounded-full bg-[#f4f1e9] px-3 py-1.5 text-[10px] font-bold text-[#786b52]">{loading?"Checking…":verification?pretty(verification.status):"Not verified"}</span>}
   </div>
   <p className="mt-3 text-xs leading-5 text-[#817a6e]">{verified&&verification?"Your Basic Verified status is active until "+new Date(verification.basicExpiresAt!).toLocaleDateString("en-KE",{day:"numeric",month:"long",year:"numeric"})+".":"Submit evidence for Founder review. A badge appears only after approval and remains valid for 12 months."}</p>
  </section>
  <SparkVerifiedPlusCheckout institutionId={institutionId} verified={verified}/>
  {latest&&<section className="rounded-xl border border-[#e9e5dc] bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-bold text-[#292820]">Latest application</h2><p className="mt-1 text-[10px] text-[#898377]">{latest.submitted_at?new Date(latest.submitted_at).toLocaleDateString("en-KE"):"Draft not yet submitted"}</p></div><span className="rounded-full bg-[#f5f1e8] px-3 py-1.5 text-[10px] font-bold text-[#786b52]">{pretty(latest.status)}</span></div>
   <p className="mt-3 text-[11px] text-[#898377]">{latest.status==="pending"?"The Founder is reviewing your documents.":latest.status==="needs_information"?"The Founder requested additional information.":latest.status==="draft"?"Finish uploading your evidence to submit the application.":latest.status==="approved"?"Your application was approved.":"Your application was not approved."}</p>
   {latest.latestReview?.reason&&<div className="mt-3 rounded-lg border border-[#eee5d4] bg-[#fbf8f0] p-3"><p className="text-[9px] font-extrabold uppercase tracking-[.16em] text-[#8b713f]">Founder feedback · {pretty(latest.latestReview.decision)}</p><p className="mt-1 whitespace-pre-wrap text-[11px] leading-5 text-[#6f695e]">{latest.latestReview.reason}</p></div>}
  </section>}
  {(!verified||renewalWindow)&&!pending&&<section className="rounded-xl border border-[#e9e5dc] bg-white p-5 sm:p-6">
   <p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Application</p>
   <h2 className="mt-2 text-lg font-bold text-[#292820]">{active?.status==="needs_information"?"Complete your application":renewalWindow||verification?.status==="expired"?"Renew Basic Verified":"Apply for Basic Verified"}</h2>
   <p className="mt-1 text-xs text-[#898377]">{renewalWindow||verification?.status==="expired"?"Submit updated evidence to renew your 12-month Basic Verified period. Renewal opens 30 days before expiry.":"Upload up to three PDF, JPEG or PNG files. Each file must be 4 MB or smaller."}</p>
   <form onSubmit={submit} className="mt-5 space-y-5">
    <label className="block text-xs font-bold text-[#39362f]">Application statement<textarea value={statement} onChange={e=>setStatement(e.target.value)} rows={3} maxLength={2000} placeholder="Briefly explain the identity or credentials submitted for review." className="mt-2 w-full rounded-lg border border-[#e4ded2] px-3 py-2.5 text-xs outline-none focus:border-[#b18c4e]"/></label>
    <div><div className="flex items-center justify-between"><p className="text-xs font-bold text-[#39362f]">Supporting documents</p><span className="text-[10px] text-[#989185]">{drafts.length}/3</span></div>
     <div className="mt-3 space-y-3">{drafts.map((item,index)=><div key={index} className="grid gap-2 rounded-lg border border-[#eee9e0] p-3 sm:grid-cols-[minmax(150px,.7fr)_minmax(0,1.3fr)_auto] sm:items-end">
      <label className="text-[10px] font-semibold text-[#716b60]">Document type<select value={item.type} onChange={e=>updateDraft(index,{type:e.target.value as DocType})} className="mt-1.5 block w-full rounded-md border border-[#e4ded2] bg-white px-2 py-2 text-xs">{choices[role].map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <label className="text-[10px] font-semibold text-[#716b60]">File<input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={e=>updateDraft(index,{file:e.target.files?.[0]??null})} className="mt-1.5 block w-full text-[10px] file:mr-2 file:rounded-md file:border-0 file:bg-[#f3efe5] file:px-2 file:py-2 file:text-[10px] file:font-bold"/></label>
      <button type="button" onClick={()=>setDrafts(old=>old.filter((_,i)=>i!==index))} disabled={drafts.length===1} className="rounded-md border border-[#e8e2d8] px-3 py-2 text-[10px] font-bold text-[#766f63] disabled:opacity-30">Remove</button>
      {item.file&&<p className="sm:col-span-3 text-[10px] text-[#8b8069]">{item.file.name} · {(item.file.size/1024/1024).toFixed(2)} MB</p>}
     </div>)}</div>
     <button type="button" onClick={()=>setDrafts(old=>old.length>=3?old:[...old,{type:choices[role][Math.min(old.length,2)].value,file:null}])} disabled={drafts.length>=3} className="mt-3 text-[10px] font-bold text-[#8c6c35] disabled:opacity-40">+ Add another document</button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eee9e0] pt-4"><p className="max-w-md text-[10px] leading-5 text-[#918a7d]">Documents are stored privately and are available only to the Founder during review.</p><button type="submit" disabled={busy||loading} className="rounded-lg bg-[#252621] px-5 py-3 text-[11px] font-bold text-white disabled:opacity-50">{busy?"Submitting…":active?"Continue application":"Submit for review"}</button></div>
   </form>
  </section>}
 </main>;
}

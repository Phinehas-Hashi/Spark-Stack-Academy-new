"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {Activity,ArrowUpRight,CheckCircle2,ChevronRight,Clock3,Database,History,LockKeyhole,RefreshCw,Save,ShieldCheck,Camera,AlertTriangle} from "lucide-react";
import {FOUNDER_CONFIG_SECTIONS,FOUNDER_CONFIG_DEFAULTS,type FounderConfigSection} from "@/lib/founder/configuration";
import {AcademyConfirmDialog,AcademyOverlay} from "@/components/ui/academy-overlay";
type Config=Record<string,Record<string,string|number|boolean>>;
type HistoryRow={id:string;config_key:string;reason:string;change_type:string;created_at:string;changed_by:string|null};
type Snapshot={id:string;label:string;created_at:string;created_by:string|null};
type RequestRow={id:string;config_key:string;proposed_value:Record<string,unknown>;reason:string;created_at:string;requested_by:string|null};
type Environment={supabase:boolean;firebase:boolean;email:boolean;sms:boolean;mpesa:boolean};
const NAV=[...FOUNDER_CONFIG_SECTIONS.map(s=>({key:s.key,label:s.label,group:s.group})),{key:"approvals",label:"Approvals & change queue",group:"Governance"},{key:"recovery",label:"Recovery & snapshots",group:"Platform"},{key:"activity",label:"Configuration history",group:"Governance"}];
const labelFor=(key:string)=>FOUNDER_CONFIG_SECTIONS.find(s=>s.key===key)?.label??(key==="*"?"Full configuration restore":key);
function formatDate(value:string){return new Date(value).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"});}
export function FounderSettingsCentre(){
 const [active,setActive]=useState("platform");
 const [configuration,setConfiguration]=useState<Config>(FOUNDER_CONFIG_DEFAULTS as Config);
 const [history,setHistory]=useState<HistoryRow[]>([]);
 const [snapshots,setSnapshots]=useState<Snapshot[]>([]);
 const [requests,setRequests]=useState<RequestRow[]>([]);
 const [environment,setEnvironment]=useState<Environment>({supabase:false,firebase:false,email:false,sms:false,mpesa:false});
 const [reason,setReason]=useState("");
 const [snapshotLabel,setSnapshotLabel]=useState("");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const [busyId,setBusyId]=useState("");
 const [confirmDialog,setConfirmDialog]=useState<{title:string;description:string;confirmLabel:string;tone:"danger"|"neutral";run:()=>void|Promise<void>}|null>(null);
 const [restoreTarget,setRestoreTarget]=useState<Snapshot|null>(null);
 const [restoreReason,setRestoreReason]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const response=await fetch("/api/founder/settings",{cache:"no-store"});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||"Could not load Founder configuration.");
   setConfiguration(data.configuration);setHistory(data.history??[]);setSnapshots(data.snapshots??[]);setRequests(data.requests??[]);setEnvironment(data.environment??{});
  }catch(e){setError(e instanceof Error?e.message:"Could not load settings.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const activeSection=FOUNDER_CONFIG_SECTIONS.find(s=>s.key===active);
 const value=activeSection?configuration[activeSection.key]??FOUNDER_CONFIG_DEFAULTS[activeSection.key]:{};
 const grouped=useMemo(()=>[...new Set(NAV.map(x=>x.group))].map(group=>({group,items:NAV.filter(x=>x.group===group)})),[]);
 function updateField(key:string,next:string|number|boolean){
  if(!activeSection)return;
  setConfiguration(current=>({...current,[activeSection.key]:{...(current[activeSection.key]??{}),[key]:next}}));
 }
 async function commitSectionSave(){
  if(!activeSection)return;
  setSaving(true);setError("");setMessage("");
  try{
   const response=await fetch("/api/founder/settings",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({section:activeSection.key,value,reason})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"Could not save configuration.");
   setMessage(data.message);setReason("");await load();
   if(data.pendingApproval)setActive("approvals");
  }catch(e){setError(e instanceof Error?e.message:"Could not save configuration.");}
  finally{setSaving(false);}
 }
 async function saveSection(){
  if(!activeSection)return;
  if(reason.trim().length<10){setError("Enter a reason of at least 10 characters before saving.");return;}
  if(activeSection.sensitive){
   setConfirmDialog({title:"Submit sensitive configuration change?",description:"This change will enter the separate Founder approval queue. It will not take effect until it is approved.",confirmLabel:"Submit for approval",tone:"neutral",run:async()=>{setConfirmDialog(null);await commitSectionSave();}});
   return;
  }
  await commitSectionSave();
 }
 async function action(body:Record<string,unknown>,successMessage?:string){
  setBusyId(String(body.requestId??body.snapshotId??body.action??"action"));setError("");setMessage("");
  try{
   const response=await fetch("/api/founder/settings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"The action could not be completed.");
   setMessage(successMessage??data.message??"Action completed.");await load();
  }catch(e){setError(e instanceof Error?e.message:"The action could not be completed.");}
  finally{setBusyId("");}
 }
 async function decide(item:RequestRow,decision:"approved"|"rejected"){
  const actionLabel=decision==="approved"?"approve and apply":"reject";
  setConfirmDialog({title:decision==="approved"?"Approve configuration request?":"Reject configuration request?",description:"You are about to "+actionLabel+" this Founder configuration request. The decision will be recorded in the governance history.",confirmLabel:decision==="approved"?"Approve & apply":"Reject request",tone:decision==="rejected"?"danger":"neutral",run:async()=>{setConfirmDialog(null);await action({action:"decision",requestId:item.id,decision});}});
 }
 async function createSnapshot(){
  if(snapshotLabel.trim().length<3){setError("Enter a snapshot name of at least 3 characters.");return;}
  await action({action:"snapshot",label:snapshotLabel.trim()},"Configuration snapshot created.");
  setSnapshotLabel("");
 }
 function restore(snapshot:Snapshot){
  setRestoreTarget(snapshot);setRestoreReason("");setError("");
 }
 async function confirmRestore(){
  if(!restoreTarget)return;
  if(restoreReason.trim().length<10){setError("Enter a restore reason of at least 10 characters.");return;}
  const snapshot=restoreTarget;setRestoreTarget(null);
  await action({action:"restore_snapshot",snapshotId:snapshot.id,reason:restoreReason.trim()});
  setRestoreReason("");setActive("approvals");
 }
 const envRows=[["Supabase database",environment.supabase],["Firebase authentication",environment.firebase],["Email delivery provider",environment.email],["SMS provider",environment.sms],["M-Pesa credentials",environment.mpesa]] as const;
 return <main className="space-y-6">
  <section className="overflow-hidden rounded-2xl border border-[#39352c] bg-[#171815] text-white shadow-sm">
   <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-end">
    <div><p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#d8bb7b]">Founder OS · Executive governance</p><h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Founder Settings</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">A single control centre for Academy configuration, platform policy, change approvals, audit history and recovery.</p></div>
    <div className="rounded-xl border border-white/10 bg-white/5 p-4 lg:min-w-[220px]"><div className="flex items-center gap-2 text-[#e3c98f]"><ShieldCheck size={16}/><span className="text-[10px] font-bold uppercase tracking-wider">Founder authority</span></div><p className="mt-2 text-xs text-white/60">All changes are authenticated, validated and recorded.</p><div className="mt-3 flex gap-2"><span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300">{requests.length} pending approvals</span><span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-white/70">{snapshots.length} snapshots</span></div></div>
   </div>
   <div className="flex flex-wrap gap-2 border-t border-white/10 px-6 py-3 sm:px-8"><Link href="/founder/platform-settings" className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-2 text-[11px] font-semibold text-white/80 hover:bg-white/15">Platform controls <ArrowUpRight size={13}/></Link><Link href="/founder/security" className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-2 text-[11px] font-semibold text-white/80 hover:bg-white/15">Security & maintenance <ArrowUpRight size={13}/></Link><Link href="/founder/premium-management" className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-2 text-[11px] font-semibold text-white/80 hover:bg-white/15">Commercial pricing <ArrowUpRight size={13}/></Link></div>
  </section>
  <div className="grid gap-5 xl:grid-cols-[250px_minmax(0,1fr)]">
   <aside className="h-fit rounded-2xl border border-[#e9e5dc] bg-white p-3">
    <div className="flex items-center justify-between px-3 pb-3 pt-2"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Settings directory</p><button onClick={()=>void load()} title="Refresh settings" className="rounded-lg p-2 text-[#817a6d] hover:bg-[#f6f3ec]"><RefreshCw size={14}/></button></div>
    <nav className="space-y-4">{grouped.map(group=><section key={group.group}><p className="px-3 pb-1 text-[9px] font-extrabold uppercase tracking-[.16em] text-[#aaa397]">{group.group}</p><div className="space-y-1">{group.items.map(item=><button key={item.key} onClick={()=>{setActive(item.key);setReason("");setError("");setMessage("");}} className={"flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[11px] font-semibold transition "+(active===item.key?"bg-[#f5f0e5] text-[#72552a]":"text-[#666157] hover:bg-[#faf9f6]")}><span>{item.label}</span>{active===item.key?<ChevronRight size={14}/>:null}</button>)}</div></section>)}</nav>
   </aside>
   <section className="min-w-0 space-y-4">
    {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">{error}</div>}
    {message&&<div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">{message}</div>}
    {loading?<div className="rounded-2xl border border-[#e9e5dc] bg-white p-10 text-center text-sm text-[#817a6d]">Loading Founder configuration…</div>:null}
    {!loading&&activeSection&&<section className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7">
     <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f0ede7] pb-5"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">{activeSection.group} · Configuration domain</p><h2 className="mt-2 text-xl font-bold text-[#292820]">{activeSection.label}</h2><p className="mt-2 max-w-2xl text-xs leading-5 text-[#817b70]">{activeSection.description}</p></div><span className={"rounded-full px-3 py-1.5 text-[10px] font-bold "+(activeSection.sensitive?"bg-amber-50 text-amber-800":"bg-[#f2f5ef] text-[#526e49]")}>{activeSection.sensitive?"Approval required":"Founder save"}</span></div>
     {activeSection.key==="integrations"&&<div className="mt-5 grid gap-2 sm:grid-cols-2">{envRows.map(([name,ready])=><div key={name} className="flex items-center justify-between rounded-lg border border-[#eeeae2] bg-[#fbfaf7] px-3 py-3"><span className="text-[11px] font-semibold text-[#5c574d]">{name}</span><span className={"rounded-full px-2.5 py-1 text-[9px] font-bold "+(ready?"bg-emerald-50 text-emerald-700":"bg-[#f2eee6] text-[#887e6c]")}>{ready?"Configuration present":"Not detected"}</span></div>)}</div>}
     <div className="mt-5 grid gap-4 md:grid-cols-2">{activeSection.fields.map(field=>{
      const current=(value as Record<string,unknown>)[field.key]??"";
      return <div key={field.key} className={"rounded-xl border border-[#eeeae2] p-4 "+(field.readOnly?"bg-[#f8f7f3]":"bg-white")}>
       {field.type==="toggle"?<label className="flex items-start justify-between gap-3"><span><span className="block text-xs font-bold text-[#302e28]">{field.label}</span><span className="mt-1 block text-[10px] leading-5 text-[#898377]">{field.description}</span></span><input type="checkbox" disabled={field.readOnly} checked={Boolean(current)} onChange={e=>updateField(field.key,e.target.checked)} className="mt-1 h-4 w-4 accent-[#96743b] disabled:opacity-60"/></label>:<><label className="block text-xs font-bold text-[#302e28]">{field.label}</label><p className="mt-1 text-[10px] leading-5 text-[#898377]">{field.description}</p>{field.type==="select"?<select disabled={field.readOnly} value={String(current)} onChange={e=>updateField(field.key,e.target.value)} className="mt-3 h-10 w-full rounded-lg border border-[#e6e1d7] bg-white px-3 text-xs disabled:bg-[#f2f0eb]">{field.options?.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>:<input disabled={field.readOnly} type={field.type==="number"?"number":field.type} min={field.min} max={field.max} maxLength={field.max} value={String(current)} onChange={e=>updateField(field.key,field.type==="number"?Number(e.target.value):e.target.value)} className="mt-3 h-10 w-full rounded-lg border border-[#e6e1d7] bg-white px-3 text-xs disabled:bg-[#f2f0eb]"/>}</>}
       {field.readOnly&&<span className="mt-2 inline-flex text-[9px] font-bold uppercase tracking-wider text-[#9b8b6c]">Locked by governance</span>}
      </div>;
     })}</div>
     <div className="mt-6 rounded-xl bg-[#faf8f2] p-4"><label className="block text-xs font-bold text-[#3b382f]">Reason for this change</label><textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} rows={2} placeholder="Explain why this configuration should change (minimum 10 characters)." className="mt-2 w-full resize-y rounded-lg border border-[#e6e1d7] bg-white p-3 text-xs outline-none focus:border-[#b79a60]"/><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="max-w-xl text-[10px] leading-5 text-[#898377]">{activeSection.sensitive?"This change will remain pending until you separately approve it in Approvals & change queue.":"The new configuration and previous value will be recorded in the append-only history."}</p><button disabled={saving||reason.trim().length<10||activeSection.fields.every(f=>f.readOnly)} onClick={()=>void saveSection()} className="inline-flex items-center gap-2 rounded-lg bg-[#201f1a] px-5 py-3 text-xs font-bold text-white hover:bg-[#38352d] disabled:opacity-40"><Save size={14}/>{saving?"Saving…":activeSection.sensitive?"Submit for approval":"Save configuration"}</button></div></div>
    </section>}
    {!loading&&active==="approvals"&&<section className="space-y-4"><div className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Governance workflow</p><h2 className="mt-2 text-xl font-bold">Approvals & change queue</h2><p className="mt-2 text-xs leading-5 text-[#817b70]">Sensitive configuration changes and snapshot restores are held here until a separate Founder decision is recorded.</p></div>{requests.length?requests.map(item=><article key={item.id} className="rounded-xl border border-[#e9e5dc] bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-[9px] font-bold text-amber-800">Pending approval</span><h3 className="mt-3 text-sm font-bold">{labelFor(item.config_key)}</h3><p className="mt-1 text-[10px] text-[#8a8478]">{formatDate(item.created_at)}</p></div><span className="text-[10px] font-semibold text-[#8a8478]">Request {item.id.slice(0,8)}</span></div><p className="mt-3 rounded-lg bg-[#faf8f2] p-3 text-xs leading-5 text-[#5d584e]">{item.reason}</p><details className="mt-3"><summary className="cursor-pointer text-[10px] font-bold text-[#8a6c36]">Review proposed configuration</summary><pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-[#1d1d19] p-3 text-[10px] text-[#e7dfcc]">{JSON.stringify(item.proposed_value,null,2)}</pre></details><div className="mt-4 flex flex-wrap gap-2"><button disabled={!!busyId} onClick={()=>void decide(item,"approved")} className="rounded-lg bg-[#1e2920] px-4 py-2.5 text-[11px] font-bold text-white disabled:opacity-50">{busyId===item.id?"Processing…":"Approve & apply"}</button><button disabled={!!busyId} onClick={()=>void decide(item,"rejected")} className="rounded-lg border border-[#e6dfd2] px-4 py-2.5 text-[11px] font-bold text-[#6c6252] disabled:opacity-50">Reject request</button></div></article>):<div className="rounded-xl border border-dashed border-[#ddd5c5] bg-white p-10 text-center"><CheckCircle2 className="mx-auto text-emerald-600" size={26}/><p className="mt-3 text-sm font-bold text-[#343128]">No pending changes</p><p className="mt-1 text-xs text-[#817b70]">Sensitive changes will appear here before they are applied.</p></div>}</section>}
    {!loading&&active==="recovery"&&<section className="space-y-4"><div className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7"><div className="flex items-center gap-2 text-[#987638]"><Database size={16}/><p className="text-[10px] font-extrabold uppercase tracking-[.18em]">Recovery management</p></div><h2 className="mt-2 text-xl font-bold">Configuration snapshots</h2><p className="mt-2 text-xs leading-5 text-[#817b70]">Capture the current configuration before significant changes. Restores are never applied immediately; they enter the approval queue first.</p><div className="mt-5 flex flex-col gap-2 sm:flex-row"><input value={snapshotLabel} onChange={e=>setSnapshotLabel(e.target.value)} maxLength={100} placeholder="Snapshot label, e.g. Pre-launch baseline" className="h-11 min-w-0 flex-1 rounded-lg border border-[#e6e1d7] px-3 text-xs"/><button disabled={busyId==="snapshot"||snapshotLabel.trim().length<3} onClick={()=>void createSnapshot()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#201f1a] px-4 py-3 text-xs font-bold text-white disabled:opacity-40"><Camera size={14}/>Create snapshot</button></div></div>{snapshots.length?snapshots.map(item=><article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e9e5dc] bg-white p-4"><div><p className="text-xs font-bold text-[#302e28]">{item.label}</p><p className="mt-1 text-[10px] text-[#8a8478]">{formatDate(item.created_at)} · {item.id.slice(0,8)}</p></div><button disabled={!!busyId} onClick={()=>void restore(item)} className="rounded-lg border border-[#d9c9a6] px-3 py-2 text-[10px] font-bold text-[#765a2d] disabled:opacity-50">Request restore</button></article>):<div className="rounded-xl border border-dashed border-[#ddd5c5] bg-white p-8 text-center text-xs text-[#817b70]">No configuration snapshots have been created.</div>}<div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-[11px] leading-5 text-amber-900"><AlertTriangle className="mb-2" size={16}/>A snapshot restores stored configuration records only. It does not restore database data, provider secrets, Firebase settings, deployments or external service state.</div></section>}
    {!loading&&active==="activity"&&<section className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7"><div className="flex items-center gap-2 text-[#987638]"><History size={16}/><p className="text-[10px] font-extrabold uppercase tracking-[.18em]">Append-only record</p></div><h2 className="mt-2 text-xl font-bold">Configuration history</h2><p className="mt-2 text-xs leading-5 text-[#817b70]">Recent settings changes, restorations and their stated reasons.</p><div className="mt-5 space-y-3">{history.length?history.map(item=><article key={item.id} className="flex gap-3 border-b border-[#f0ede7] pb-3"><div className="mt-1 rounded-lg bg-[#f5f0e5] p-2 text-[#8d6d37]"><Activity size={14}/></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold text-[#302e28]">{labelFor(item.config_key)} · {item.change_type==="restored"?"Restored":"Updated"}</p><span className="text-[9px] text-[#918a7e]">{formatDate(item.created_at)}</span></div><p className="mt-1 text-[11px] leading-5 text-[#716b60]">{item.reason}</p><p className="mt-1 text-[9px] text-[#a19a8d]">Actor ID: {item.changed_by??"Unavailable"} · Record {item.id.slice(0,8)}</p></div></article>):<p className="rounded-lg bg-[#faf8f2] p-5 text-xs text-[#817b70]">No configuration changes have been recorded yet.</p>}</div></section>}
   </section>
  </div>
  <section className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-[#e9e5dc] bg-white p-4"><div className="flex items-center gap-2 text-[#8a6b37]"><LockKeyhole size={15}/><span className="text-[10px] font-bold uppercase tracking-wider">Restricted access</span></div><p className="mt-2 text-xs text-[#746e63]">Only the Founder role can read or change these configuration records.</p></div><div className="rounded-xl border border-[#e9e5dc] bg-white p-4"><div className="flex items-center gap-2 text-[#8a6b37]"><Clock3 size={15}/><span className="text-[10px] font-bold uppercase tracking-wider">Approval checkpoints</span></div><p className="mt-2 text-xs text-[#746e63]">Security, finance, privacy, integrations and advanced changes require a separate approval action.</p></div><div className="rounded-xl border border-[#e9e5dc] bg-white p-4"><div className="flex items-center gap-2 text-[#8a6b37]"><History size={15}/><span className="text-[10px] font-bold uppercase tracking-wider">Recoverable history</span></div><p className="mt-2 text-xs text-[#746e63]">Previous values are preserved. Snapshot restores enter the approval queue.</p></div></section>
  <p className="text-[10px] leading-5 text-[#938c7f]">Important: this first configuration layer stores and governs policy values. A setting only changes runtime behaviour where the relevant authentication, notification, portal or infrastructure module has been explicitly connected to it. Provider secrets are not stored here. Pricing and institution fees remain governed by the separate Founder Commercial Pricing Catalogue.</p>
  <AcademyConfirmDialog open={Boolean(confirmDialog)} onClose={()=>setConfirmDialog(null)} onConfirm={()=>{void confirmDialog?.run();}} title={confirmDialog?.title??"Confirm action"} description={confirmDialog?.description??""} confirmLabel={confirmDialog?.confirmLabel??"Confirm"} tone={confirmDialog?.tone??"neutral"} busy={saving||Boolean(busyId)}/>
  <AcademyOverlay open={Boolean(restoreTarget)} onClose={()=>setRestoreTarget(null)} title="Request configuration restore" description={restoreTarget?("Restore request for “"+restoreTarget.label+"”. It will enter the Founder approval queue and will not apply immediately."):""} size="sm">
   <label className="block text-xs font-semibold text-[#3b382f]">Reason for restore<textarea value={restoreReason} onChange={e=>setRestoreReason(e.target.value)} maxLength={500} rows={3} placeholder="Explain why this configuration snapshot should be restored (minimum 10 characters)." className="mt-2 w-full resize-y rounded-lg border border-[#e6e1d7] bg-white p-3 text-xs outline-none focus:border-[#b79a60]"/></label>
   <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={()=>setRestoreTarget(null)} className="rounded-lg border border-[#e5dfd3] bg-white px-4 py-2.5 text-xs font-semibold text-[#625d53]">Cancel</button><button type="button" disabled={restoreReason.trim().length<10||Boolean(busyId)} onClick={()=>void confirmRestore()} className="rounded-lg bg-[#292a25] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-40">Request restore</button></div>
  </AcademyOverlay>
 </main>;
}

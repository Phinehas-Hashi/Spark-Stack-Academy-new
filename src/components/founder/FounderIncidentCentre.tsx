"use client";

import { FormEvent, useEffect, useState } from "react";

type IncidentUpdate={action:string;created_at:string;actor_name?:string;metadata:Record<string,unknown>};
type Incident={id:string;title:string;summary:string;severity:"low"|"medium"|"high"|"critical";status:"investigating"|"identified"|"monitoring"|"resolved";impact:string;affected_portals:string[];affected_services:string[];maintenance_id?:string|null;created_at:string;updated_at:string;timeline:IncidentUpdate[]};
type Maintenance={id:string;title:string;status:string;starts_at:string;ends_at:string;scope:string;mode:string};

const severityStyle:Record<string,string>={critical:"border-red-200 bg-red-50 text-red-700",high:"border-orange-200 bg-orange-50 text-orange-700",medium:"border-amber-200 bg-amber-50 text-amber-800",low:"border-slate-200 bg-slate-50 text-slate-600"};
const statuses=["investigating","identified","monitoring","resolved"];
const portals=["student","instructor","admin","institution","founder"];
const services=["authentication","course_access","marketplace","course_publishing","enrollment","payments","mpesa","instructor_payouts","institution_onboarding"];

function when(value:string){return new Intl.DateTimeFormat("en-KE",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value))}
function hoursBetween(start:string,end:string){return Math.max(0,(new Date(end).getTime()-new Date(start).getTime())/3600000)}

export function FounderIncidentCentre({initialIncidents,maintenance}:{initialIncidents:Incident[];maintenance:Maintenance[]}){
 const [incidents,setIncidents]=useState(initialIncidents);
 useEffect(()=>{let active=true;fetch("/api/founder/control-tower/incidents",{cache:"no-store"}).then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error||"Could not load incidents.");return data;}).then(data=>{if(active)setIncidents(Array.isArray(data.incidents)?data.incidents:[]);}).catch(error=>{if(active)setError(error instanceof Error?error.message:"Could not load incidents.");});return()=>{active=false};},[]);
 const [title,setTitle]=useState("");const [summary,setSummary]=useState("");const [impact,setImpact]=useState("");
 const [severity,setSeverity]=useState<Incident["severity"]>("high");
 const [affectedPortals,setAffectedPortals]=useState<string[]>(["student"]);
 const [affectedServices,setAffectedServices]=useState<string[]>([]);
 const [maintenanceId,setMaintenanceId]=useState("");
 const [updateText,setUpdateText]=useState<Record<string,string>>({});
 const [status,setStatus]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false);const [busyId,setBusyId]=useState("");const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const open=incidents.filter(x=>x.status!=="resolved");
 const critical=open.filter(x=>x.severity==="critical").length;
 const completed=maintenance.filter(x=>x.status==="completed");
 const plannedHours=completed.reduce((n,x)=>n+hoursBetween(x.starts_at,x.ends_at),0);
 const nextWindows=maintenance.filter(x=>["scheduled","active"].includes(x.status)).sort((a,b)=>new Date(a.starts_at).getTime()-new Date(b.starts_at).getTime());
 function toggle(value:string,values:string[],setter:(v:string[])=>void){setter(values.includes(value)?values.filter(x=>x!==value):[...values,value])}
 async function create(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/founder/control-tower/incidents",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,summary,impact,severity,affectedPortals,affectedServices,maintenanceId:maintenanceId||null})});
   const data=await r.json();if(!r.ok)throw new Error(data.error||"Could not record incident.");
   setIncidents(x=>[data.incident,...x]);setTitle("");setSummary("");setImpact("");setNotice("Incident recorded. Its timeline is now active in the operations log.");
  }catch(e){setError(e instanceof Error?e.message:"Could not record incident.");}finally{setBusy(false)}
 }
 async function appendUpdate(id:string){
  const text=String(updateText[id]||"").trim();if(!text)return;
  setBusyId(id);setError("");setNotice("");
  try{
   const r=await fetch("/api/founder/control-tower/incidents",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,update:text,status:status[id]||undefined})});
   const data=await r.json();if(!r.ok)throw new Error(data.error||"Could not update incident.");
   setIncidents(x=>x.map(item=>item.id===id?data.incident:item));setUpdateText(x=>({...x,[id]:""}));setNotice("Incident timeline updated.");
  }catch(e){setError(e instanceof Error?e.message:"Could not update incident.");}finally{setBusyId("")}
 }
 return <main className="space-y-6">
  <section className="overflow-hidden rounded-2xl border border-[#2b2a27] bg-[#171819] p-6 text-white sm:p-8">
   <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#d7b978]">Founder OS · Reliability operations</p><h1 className="mt-3 text-3xl font-semibold">Incident & Operations Centre</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">Record service incidents, track severity and impact, publish operational updates, and coordinate restoration with planned maintenance.</p></div><span className="rounded-full border border-[#d7b978]/30 bg-[#d7b978]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#e8d4a6]">Founder authority</span></div>
   <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Open incidents",open.length],["Critical incidents",critical],["Upcoming windows",nextWindows.filter(x=>x.status==="scheduled").length],["Recorded maintenance hours",plannedHours.toFixed(1)+"h"]].map(([label,value])=><div key={String(label)} className="rounded-xl border border-white/10 bg-white/[.04] p-4"><p className="text-[9px] font-bold uppercase tracking-wider text-white/45">{label}</p><p className="mt-1 text-2xl font-semibold text-[#e2c78f]">{value}</p></div>)}</div>
  </section>
  <section className="grid gap-5 xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
   <form onSubmit={create} className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7">
    <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Incident intake</p><h2 className="mt-2 text-xl font-bold text-[#25241f]">Record a service incident</h2><p className="mt-1 text-xs leading-5 text-[#858077]">Use this for unplanned disruptions, security events or degraded Academy services. Recording an incident does not automatically change service availability.</p>
    <div className="mt-5 space-y-4">
     <label className="block text-xs font-semibold text-[#514c42]">Incident title<input required minLength={5} maxLength={140} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Student course access disruption" className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm"/></label>
     <label className="block text-xs font-semibold text-[#514c42]">Incident summary<textarea required minLength={10} maxLength={2000} rows={3} value={summary} onChange={e=>setSummary(e.target.value)} placeholder="Describe what has happened and what is currently known." className="mt-2 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 py-3 text-sm"/></label>
     <label className="block text-xs font-semibold text-[#514c42]">User impact<textarea maxLength={1200} rows={2} value={impact} onChange={e=>setImpact(e.target.value)} placeholder="Who is affected, and what can they not do?" className="mt-2 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 py-3 text-sm"/></label>
     <label className="block text-xs font-semibold text-[#514c42]">Severity<select value={severity} onChange={e=>setSeverity(e.target.value as Incident["severity"])} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm"><option value="low">Low · limited impact</option><option value="medium">Medium · partial degradation</option><option value="high">High · major user impact</option><option value="critical">Critical · platform-wide or security risk</option></select></label>
     <fieldset className="rounded-xl border border-[#eee9df] p-4"><legend className="px-1 text-xs font-bold text-[#514c42]">Affected portals</legend><div className="grid grid-cols-2 gap-3">{portals.map(v=><label key={v} className="flex items-center gap-2 text-xs capitalize text-[#625d53]"><input type="checkbox" checked={affectedPortals.includes(v)} onChange={()=>toggle(v,affectedPortals,setAffectedPortals)} className="accent-[#9b7b42]"/>{v}</label>)}</div></fieldset>
     <fieldset className="rounded-xl border border-[#eee9df] p-4"><legend className="px-1 text-xs font-bold text-[#514c42]">Affected services</legend><div className="grid grid-cols-2 gap-3">{services.map(v=><label key={v} className="flex items-center gap-2 text-xs text-[#625d53]"><input type="checkbox" checked={affectedServices.includes(v)} onChange={()=>toggle(v,affectedServices,setAffectedServices)} className="accent-[#9b7b42]"/>{v.replaceAll("_"," ")}</label>)}</div></fieldset>
     <label className="block text-xs font-semibold text-[#514c42]">Related maintenance window · optional<select value={maintenanceId} onChange={e=>setMaintenanceId(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm"><option value="">No linked maintenance</option>{maintenance.map(x=><option key={x.id} value={x.id}>{x.title} · {x.status}</option>)}</select></label>
     {error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}{notice&&<p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
     <button disabled={busy} type="submit" className="w-full rounded-lg bg-[#1b1b18] px-4 py-3.5 text-xs font-bold text-white disabled:opacity-50">{busy?"Recording…":"Record incident"}</button>
    </div>
   </form>
   <section className="space-y-5">
    <div className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7"><div className="flex items-center justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Live incident register</p><h2 className="mt-2 text-xl font-bold text-[#25241f]">Active and recent incidents</h2></div><span className="text-[10px] text-[#8b8579]">{incidents.length} recorded</span></div>
     <div className="mt-5 space-y-4">{incidents.length===0&&<div className="rounded-xl border border-dashed border-[#ded7c8] p-8 text-center text-xs text-[#898377]">No incidents have been recorded.</div>}
      {incidents.map(item=><article key={item.id} className="rounded-xl border border-[#eee9df] p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="text-sm font-bold text-[#302e28]">{item.title}</h3><p className="mt-1 text-[10px] text-[#969083]">Opened {when(item.created_at)}</p></div><div className="flex flex-wrap gap-1.5"><span className={"rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase "+severityStyle[item.severity]}>{item.severity}</span><span className="rounded-full border border-[#e8e2d7] bg-[#faf8f3] px-2.5 py-1 text-[9px] font-bold uppercase text-[#625d53]">{item.status}</span></div></div>
       <p className="mt-3 text-xs leading-5 text-[#6f6a60]">{item.summary}</p>{item.impact&&<p className="mt-2 rounded-lg bg-[#fbf8f0] p-3 text-[11px] leading-5 text-[#806b45]">Impact: {item.impact}</p>}
       <div className="mt-3 flex flex-wrap gap-1">{item.affected_portals.map(x=><span key={x} className="rounded-full bg-[#f7f4ec] px-2 py-1 text-[9px] capitalize text-[#756344]">{x}</span>)}{item.affected_services.map(x=><span key={x} className="rounded-full bg-[#f0f1f2] px-2 py-1 text-[9px] text-[#62656a]">{x.replaceAll("_"," ")}</span>)}</div>
       <div className="mt-4 border-t border-[#f0ede7] pt-3"><p className="text-[10px] font-bold uppercase tracking-wider text-[#987638]">Incident timeline</p><div className="mt-3 space-y-3">{item.timeline.map((event,i)=><div key={event.created_at+i} className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#b89a5c]"/><div><p className="text-[10px] font-semibold text-[#514c42]">{event.action.replace("academy_incident_","").replaceAll("_"," ")} · {when(event.created_at)}</p><p className="mt-1 text-[11px] leading-5 text-[#858077]">{String(event.metadata.update||event.metadata.summary||"Incident record created")}</p></div></div>)}</div></div>
       {item.status!=="resolved"&&<div className="mt-4 space-y-2 border-t border-[#f0ede7] pt-3"><label className="block text-[10px] font-semibold text-[#514c42]">Operational update<textarea value={updateText[item.id]||""} onChange={e=>setUpdateText(x=>({...x,[item.id]:e.target.value}))} rows={2} maxLength={2000} placeholder="Record investigation findings, mitigation or restoration progress." className="mt-2 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] p-3 text-xs"/></label><div className="flex flex-wrap gap-2"><select value={status[item.id]||item.status} onChange={e=>setStatus(x=>({...x,[item.id]:e.target.value}))} className="h-9 flex-1 rounded-lg border border-[#e4dfd4] bg-white px-2 text-[10px] capitalize">{statuses.map(s=><option key={s} value={s}>{s}</option>)}</select><button type="button" disabled={busyId===item.id||!String(updateText[item.id]||"").trim()} onClick={()=>appendUpdate(item.id)} className="rounded-lg bg-[#1b1b18] px-4 py-2 text-[10px] font-bold text-white disabled:opacity-40">{busyId===item.id?"Saving…":"Publish update"}</button></div></div>}
      </article>)}
     </div>
    </div>
    <details className="group rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Maintenance calendar</p><h2 className="mt-2 text-xl font-bold text-[#25241f]">Upcoming and completed windows <span className="text-xs text-[#898377]">({nextWindows.length})</span></h2></div><span className="text-[10px] font-bold text-[#80602c] group-open:hidden">Show</span><span className="hidden text-[10px] font-bold text-[#80602c] group-open:inline">Hide</span></summary><div className="mt-4 space-y-3">{nextWindows.length===0&&<p className="rounded-xl border border-dashed border-[#ded7c8] p-5 text-center text-xs text-[#898377]">No upcoming or active maintenance windows.</p>}{nextWindows.map(x=><div key={x.id} className="flex items-start justify-between gap-3 border-b border-[#f0ede7] pb-3 last:border-0"><div><p className="text-xs font-bold text-[#514c42]">{x.title}</p><p className="mt-1 text-[10px] text-[#858077]">{when(x.starts_at)} – {when(x.ends_at)}</p><p className="mt-1 text-[9px] capitalize text-[#969083]">{x.mode.replaceAll("_"," ")} · {x.scope}</p></div><span className="rounded-full bg-[#f7f4ec] px-2.5 py-1 text-[9px] font-bold uppercase text-[#756344]">{x.status}</span></div>)}</div>
     <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-[#fbf8f0] p-3"><p className="text-[9px] font-bold uppercase text-[#987638]">Completed windows</p><p className="mt-1 text-xl font-semibold text-[#514c42]">{completed.length}</p></div><div className="rounded-xl bg-[#fbf8f0] p-3"><p className="text-[9px] font-bold uppercase text-[#987638]">Scheduled duration</p><p className="mt-1 text-xl font-semibold text-[#514c42]">{plannedHours.toFixed(1)}h</p></div></div><p className="mt-3 text-[10px] leading-5 text-[#8b8579]">Duration is calculated from planned start/end timestamps for completed windows. It is not independently measured service downtime.</p>
    </div>
    </details>
   </section>
  </section>
 </main>;
}

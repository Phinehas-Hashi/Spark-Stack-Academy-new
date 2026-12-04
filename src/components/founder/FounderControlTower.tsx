"use client";
import { type FormEvent, useMemo, useState } from "react";

type Job={id:string;event_key:string;scheduled_for:string;status:string};
type EventRow={id:string;title:string;description:string;scope:string;target_portals:string[];target_services:string[];mode:string;status:string;starts_at:string;ends_at:string;notify_roles:string[];created_at:string;jobs?:Job[]};
const portals=[["student","Student"],["instructor","Instructor"],["admin","Admin"],["institution","Institution"],["founder","Founder"]];
const services=[["authentication","Authentication"],["course_access","Course access"],["marketplace","Marketplace"],["course_publishing","Course publishing"],["enrollment","Enrolment"],["payments","Payments"],["mpesa","M-Pesa"],["instructor_payouts","Instructor payouts"],["institution_onboarding","Institution onboarding"]];
const roles=[["student","Students"],["instructor","Instructors"],["admin","Administrators"],["institution_owner","Institution owners"],["institution_staff","Institution staff"],["founder","Founder"]];
function localTime(offset:number){const d=new Date(Date.now()+offset*60000);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)}
function dateLabel(v:string){return new Intl.DateTimeFormat("en-KE",{dateStyle:"medium",timeStyle:"short"}).format(new Date(v))}
function statusStyle(s:string){return s==="active"?"border-amber-200 bg-amber-50 text-amber-800":s==="completed"?"border-emerald-200 bg-emerald-50 text-emerald-800":s==="cancelled"?"border-slate-200 bg-slate-100 text-slate-600":"border-blue-200 bg-blue-50 text-blue-800"}

export function FounderControlTower({initialEvents}:{initialEvents:EventRow[]}){
 const [events,setEvents]=useState(initialEvents),[title,setTitle]=useState(""),[description,setDescription]=useState("");
 const [scope,setScope]=useState("portals"),[mode,setMode]=useState("maintenance");
 const [selectedPortals,setSelectedPortals]=useState<string[]>(["student"]),[selectedServices,setSelectedServices]=useState<string[]>([]);
 const [audience,setAudience]=useState<string[]>(["student"]),[startsAt,setStartsAt]=useState(localTime(60)),[endsAt,setEndsAt]=useState(localTime(120));
 const [busy,setBusy]=useState(false),[busyId,setBusyId]=useState(""),[notice,setNotice]=useState(""),[error,setError]=useState("");
 const scheduled=useMemo(()=>events.filter(x=>x.status==="scheduled").length,[events]);
 const active=useMemo(()=>events.filter(x=>x.status==="active").length,[events]);
 const completed=useMemo(()=>events.filter(x=>x.status==="completed").length,[events]);
 function toggle(v:string,values:string[],setter:(x:string[])=>void){setter(values.includes(v)?values.filter(x=>x!==v):[...values,v])}
 async function create(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/founder/control-tower",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,description,scope,mode,targetPortals:scope==="platform"?portals.map(x=>x[0]):selectedPortals,targetServices:selectedServices,notifyRoles:audience,startsAt:new Date(startsAt).toISOString(),endsAt:new Date(endsAt).toISOString()})});
   const data=await r.json();if(!r.ok)throw new Error(data.error||"Could not schedule maintenance.");
   setEvents(x=>[data.event,...x]);setTitle("");setDescription("");setNotice("Maintenance scheduled. Notification jobs are queued for the selected audiences.");
  }catch(e){setError(e instanceof Error?e.message:"Could not schedule maintenance.");}finally{setBusy(false)}
 }
 async function update(id:string,action:"cancel"|"complete"){
  setBusyId(id);setError("");setNotice("");
  try{const r=await fetch("/api/founder/control-tower",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,action})});const data=await r.json();if(!r.ok)throw new Error(data.error||"Could not update event.");setEvents(x=>x.map(row=>row.id===id?{...row,...data.event}:row));setNotice(action==="cancel"?"Maintenance cancelled. Affected users will receive a notice.":"Maintenance marked complete. Affected users will receive a restoration notice.");}
  catch(e){setError(e instanceof Error?e.message:"Could not update event.");}finally{setBusyId("")}
 }
 const CheckGroup=({items,values,setter}:{items:string[][];values:string[];setter:(x:string[])=>void})=><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{items.map(([v,label])=><label key={v} className="flex items-center gap-2 text-xs text-[#625d53]"><input type="checkbox" checked={values.includes(v)} onChange={()=>toggle(v,values,setter)} className="accent-[#9b7b42]"/>{label}</label>)}</div>;
 return <main className="space-y-6">
  <section className="overflow-hidden rounded-2xl border border-[#2b2a27] bg-[#171819] p-6 text-white sm:p-8">
   <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#d7b978]">Founder OS · Operational command</p><h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Control Tower</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">Schedule maintenance across portals and services, coordinate affected audiences, and track every operational window.</p></div><span className="rounded-full border border-[#d7b978]/30 bg-[#d7b978]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#e8d4a6]">Founder authority</span></div>
   <div className="mt-7 grid grid-cols-3 gap-2 sm:gap-3">{[["Scheduled",scheduled],["Active now",active],["Completed",completed]].map(([l,v])=><div key={String(l)} className="rounded-xl border border-white/10 bg-white/[.04] p-3 sm:p-4"><p className="text-[9px] font-bold uppercase tracking-wider text-white/45">{l}</p><p className="mt-1 text-2xl font-semibold text-[#e2c78f]">{v}</p></div>)}</div>
  </section>
  <section className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
   <form onSubmit={create} className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7">
    <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Maintenance planner</p><h2 className="mt-2 text-xl font-bold text-[#25241f]">Create maintenance window</h2><p className="mt-1 text-xs leading-5 text-[#858077]">Set impact, timing and notification audiences. Supabase Cron handles activation, restoration and in-app notices.</p>
    <div className="mt-5 space-y-4">
     <label className="block text-xs font-semibold text-[#514c42]">Maintenance title<input required minLength={5} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Student learning system upgrade" className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm"/></label>
     <label className="block text-xs font-semibold text-[#514c42]">User-facing explanation<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={2000} rows={3} placeholder="Explain what is changing and what users should expect." className="mt-2 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 py-3 text-sm"/></label>
     <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-xs font-semibold text-[#514c42]">Maintenance scope<select value={scope} onChange={e=>setScope(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm"><option value="platform">Entire Academy</option><option value="portals">Selected portals</option><option value="services">Selected services</option></select></label>
      <label className="block text-xs font-semibold text-[#514c42]">Operating mode<select value={mode} onChange={e=>setMode(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm"><option value="maintenance">Unavailable during maintenance</option><option value="read_only">Read-only access</option><option value="limited">Limited functionality</option></select></label>
     </div>
     {scope==="portals"&&<fieldset className="rounded-xl border border-[#eee9df] p-4"><legend className="px-1 text-xs font-bold text-[#514c42]">Affected portals</legend><CheckGroup items={portals as string[][]} values={selectedPortals} setter={setSelectedPortals}/></fieldset>}
     {scope==="services"&&<fieldset className="rounded-xl border border-[#eee9df] p-4"><legend className="px-1 text-xs font-bold text-[#514c42]">Affected services</legend><CheckGroup items={services as string[][]} values={selectedServices} setter={setSelectedServices}/></fieldset>}
     <fieldset className="rounded-xl border border-[#eee9df] p-4"><legend className="px-1 text-xs font-bold text-[#514c42]">Notify these user groups</legend><CheckGroup items={roles as string[][]} values={audience} setter={setAudience}/><p className="mt-3 text-[10px] leading-4 text-[#8b8579]">Only active accounts in selected roles receive notices.</p></fieldset>
     <div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-semibold text-[#514c42]">Starts · device local time<input required type="datetime-local" value={startsAt} onChange={e=>setStartsAt(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm"/></label><label className="block text-xs font-semibold text-[#514c42]">Ends · device local time<input required type="datetime-local" value={endsAt} onChange={e=>setEndsAt(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm"/></label></div>
     {error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}{notice&&<p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
     <button disabled={busy} type="submit" className="w-full rounded-lg bg-[#1b1b18] px-4 py-3.5 text-xs font-bold text-white hover:bg-[#343229] disabled:opacity-50">{busy?"Scheduling…":"Schedule maintenance window"}</button>
    </div>
   </form>
   <aside className="space-y-4">
    <section className="rounded-2xl border border-[#e9e5dc] bg-white p-5"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Automated communication</p><h2 className="mt-2 text-lg font-bold text-[#25241f]">Notification timeline</h2><div className="mt-4 space-y-3">{[["When scheduled","Immediate in-app confirmation."],["24 hours before","Reminder queued when the window is at least 24 hours away."],["1 hour before","Final reminder before maintenance begins."],["At start and finish","Start and service-restored notifications."]].map(([h,d])=><div key={h} className="flex gap-3 border-b border-[#f0ede7] pb-3 last:border-0"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#b89a5c]"/><div><p className="text-xs font-bold text-[#514c42]">{h}</p><p className="mt-1 text-[11px] leading-5 text-[#858077]">{d}</p></div></div>)}</div><p className="mt-4 rounded-lg bg-[#fbf8f0] p-3 text-[10px] leading-5 text-[#806b45]">Phase 1 delivers in-app notifications. Email and SMS providers will be connected separately.</p></section>
    <section className="rounded-2xl border border-[#e9e5dc] bg-white p-5"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Operational safeguards</p><ul className="mt-3 space-y-2 text-[11px] leading-5 text-[#77736b]"><li>• Founder-only schedule creation and cancellation.</li><li>• Timezone-aware start and end timestamps.</li><li>• Deduplicated notices to prevent duplicates on retry.</li><li>• Every manual change is recorded in the audit trail.</li><li>• This phase schedules and communicates maintenance; service/API enforcement is the next layer.</li></ul></section>
   </aside>
  </section>
  <section className="rounded-2xl border border-[#e9e5dc] bg-white p-5 sm:p-7"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Operational history</p><h2 className="mt-2 text-xl font-bold text-[#25241f]">Maintenance windows</h2></div><p className="text-[10px] text-[#8b8579]">Newest first · Device timezone</p></div>
   <div className="mt-5 space-y-3">{events.length===0&&<div className="rounded-xl border border-dashed border-[#ded7c8] p-8 text-center text-xs text-[#898377]">No maintenance windows have been created.</div>}
    {events.map(event=><article key={event.id} className="rounded-xl border border-[#eee9df] p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold text-[#302e28]">{event.title}</h3><span className={"rounded-full border px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider "+statusStyle(event.status)}>{event.status}</span></div>{event.description&&<p className="mt-2 max-w-3xl text-xs leading-5 text-[#77736b]">{event.description}</p>}</div><div className="flex gap-2">{event.status==="scheduled"&&<button type="button" disabled={busyId===event.id} onClick={()=>update(event.id,"cancel")} className="rounded-lg border border-[#e7d6d3] px-3 py-2 text-[10px] font-bold text-[#9a5148] disabled:opacity-50">Cancel</button>}{event.status==="active"&&<button type="button" disabled={busyId===event.id} onClick={()=>update(event.id,"complete")} className="rounded-lg border border-[#d6e5d8] px-3 py-2 text-[10px] font-bold text-[#3d7048] disabled:opacity-50">Mark complete</button>}</div></div>
     <div className="mt-4 grid gap-3 border-t border-[#f0ede7] pt-3 text-[10px] sm:grid-cols-3"><div><p className="text-[#969083]">Start</p><p className="mt-1 font-semibold text-[#514c42]">{dateLabel(event.starts_at)}</p></div><div><p className="text-[#969083]">End</p><p className="mt-1 font-semibold text-[#514c42]">{dateLabel(event.ends_at)}</p></div><div><p className="text-[#969083]">Mode · scope</p><p className="mt-1 font-semibold capitalize text-[#514c42]">{event.mode.replace("_"," ")} · {event.scope}</p></div></div>
     <div className="mt-3 flex flex-wrap gap-1.5">{event.target_portals.map(p=><span key={p} className="rounded-full bg-[#f7f4ec] px-2.5 py-1 text-[9px] font-semibold capitalize text-[#756344]">{p} portal</span>)}{event.target_services.map(s=><span key={s} className="rounded-full bg-[#f0f1f2] px-2.5 py-1 text-[9px] font-semibold text-[#62656a]">{s.replaceAll("_"," ")}</span>)}<span className="rounded-full bg-[#f7f4ec] px-2.5 py-1 text-[9px] font-semibold text-[#756344]">{event.jobs?.filter(j=>j.status==="sent").length??0} notification dispatches sent</span></div>
    </article>)}
   </div>
  </section>
 </main>;
}

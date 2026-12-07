"use client";
import {useState} from "react";

type Price={price_key:string;revenue_stream_key:string;label:string;description:string;amount_kes:number|null;currency:string;billing_unit:string;status:string;approved_at:string|null};
type History={id:string;price_key:string;previous_amount_kes:number|null;new_amount_kes:number;reason:string;action:string;created_at:string};
const streamLabels:Record<string,string>={premium_learner_memberships:"Premium learner memberships",assessments_examinations:"Assessments and examinations",certificates_verification:"Certificates and verification"};
export function CommercialPricingCatalogue({initialPrices,history}:{initialPrices:Price[];history:History[]}) {
 const [prices,setPrices]=useState(initialPrices);
 const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(initialPrices.map(p=>[p.price_key,p.amount_kes==null?"":String(p.amount_kes)])));
 const [reasons,setReasons]=useState<Record<string,string>>({});
 const [saving,setSaving]=useState<string|null>(null);
 const [notice,setNotice]=useState<{key:string;ok:boolean;message:string}|null>(null);
 async function approve(key:string){
  setSaving(key);setNotice(null);
  try{
   const response=await fetch("/api/founder/commercial-pricing",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({priceKey:key,amountKes:Number(values[key]),reason:reasons[key]||""})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Price approval failed.");
   setPrices(current=>current.map(p=>p.price_key===key?{...p,amount_kes:Number(values[key]),status:"approved",approved_at:new Date().toISOString()}:p));
   setNotice({key,ok:true,message:"Founder-approved price saved. Checkout remains subject to revenue-stream activation."});
  }catch(error){setNotice({key,ok:false,message:error instanceof Error?error.message:"Price approval failed."});}
  finally{setSaving(null);}
 }
 const grouped=new Map<string,Price[]>();for(const p of prices){const list=grouped.get(p.revenue_stream_key)||[];list.push(p);grouped.set(p.revenue_stream_key,list);}
 return <div className="space-y-6">
  <div className="rounded-2xl border border-[#e8dfcc] bg-[#fffaf0] p-5"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#98743b]">Founder approval authority</p><h2 className="mt-2 text-base font-semibold text-[#28261f]">No unapproved prices reach checkout</h2><p className="mt-2 text-xs leading-5 text-[#6e685b]">Saving a price here records the Founder approval and creates an immutable history entry. This does not activate a revenue stream or enable M-Pesa. Commercial activation remains a separate control.</p></div>
  {[...grouped.entries()].map(([stream,items])=><section key={stream} className="overflow-hidden rounded-2xl border border-[#e8e3d9] bg-white">
   <header className="border-b border-[#eeeae2] px-5 py-4"><p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Commercial catalogue</p><h2 className="mt-1 text-base font-bold text-[#292820]">{streamLabels[stream]||stream}</h2></header>
   <div className="divide-y divide-[#f0ede7]">{items.map(item=><article key={item.price_key} className="grid gap-4 p-5 lg:grid-cols-[1fr_260px]">
    <div><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-[#292820]">{item.label}</h3><span className={"rounded-full px-2.5 py-1 text-[9px] font-bold "+(item.status==="approved"?"bg-emerald-50 text-emerald-800":"bg-[#f3f0e9] text-[#766b57]")}>{item.status.replaceAll("_"," ")}</span></div><p className="mt-1 text-xs leading-5 text-[#77736b]">{item.description}</p><p className="mt-2 text-[10px] text-[#a09788]">Key: {item.price_key} · Billing: {item.billing_unit.replaceAll("_"," ")}</p><p className="mt-2 text-xs font-semibold text-[#4e493f]">Current price: {item.amount_kes==null?"Not set":"KSh "+Number(item.amount_kes).toLocaleString("en-KE")}</p></div>
    <div className="space-y-2"><label className="block text-[10px] font-semibold text-[#4c4941]">Approved price (KES)<input type="number" min="1" max="10000000" step="1" value={values[item.price_key]??""} onChange={e=>setValues(v=>({...v,[item.price_key]:e.target.value}))} placeholder="Enter Founder-approved price" className="mt-1.5 h-10 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-xs outline-none focus:border-[#b99a5d]"/></label><label className="block text-[10px] font-semibold text-[#4c4941]">Approval note<input value={reasons[item.price_key]||""} onChange={e=>setReasons(v=>({...v,[item.price_key]:e.target.value}))} maxLength={500} placeholder="Reason / approval reference" className="mt-1.5 h-10 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-xs outline-none focus:border-[#b99a5d]"/></label><button type="button" disabled={saving!==null||!values[item.price_key]} onClick={()=>approve(item.price_key)} className="h-10 w-full rounded-lg bg-[#1b1b18] text-[10px] font-bold text-white disabled:opacity-50">{saving===item.price_key?"Saving approval…":item.status==="approved"?"Update approved price":"Approve price"}</button>{notice?.key===item.price_key&&<p role="status" className={"rounded-lg p-2 text-[10px] "+(notice.ok?"bg-emerald-50 text-emerald-800":"bg-amber-50 text-amber-800")}>{notice.message}</p>}</div>
   </article>)}</div>
  </section>)}
  <details className="group overflow-hidden rounded-2xl border border-[#e8e3d9] bg-white"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden"><div><h2 className="text-sm font-bold">Price approval history <span className="ml-1 text-xs text-[#898377]">({history.length})</span></h2><p className="mt-1 text-[10px] text-[#898377]">Recent changes across all commercial catalogue items</p></div><span className="text-[10px] font-bold text-[#80602c] group-open:hidden">Show</span><span className="hidden text-[10px] font-bold text-[#80602c] group-open:inline">Hide</span></summary>{history.length?<div className="divide-y divide-[#f0ede7]">{history.map(h=><article key={h.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"><div><p className="text-xs font-semibold">{prices.find(p=>p.price_key===h.price_key)?.label||h.price_key}</p><p className="mt-1 text-[10px] text-[#898377]">{h.action.replaceAll("_"," ")} · {h.reason||"No approval note"} · {new Date(h.created_at).toLocaleString("en-KE")}</p></div><p className="text-xs font-bold tabular-nums">{h.previous_amount_kes==null?"Not set":"KSh "+Number(h.previous_amount_kes).toLocaleString("en-KE")} → KSh {Number(h.new_amount_kes).toLocaleString("en-KE")}</p></article>)}</div>:<p className="p-5 text-xs text-[#898377]">No price approvals recorded yet.</p>}</details>
 </div>;
}

"use client";

import { useState } from "react";

type Plan = { pricing_key: string; amount_kes: number; currency: string };
const labels: Record<string,string> = { premium_monthly: "Monthly membership", premium_annual: "Annual membership" };

export function PremiumPricingManager({ plans }: { plans: Plan[] }) {
  const [values,setValues] = useState<Record<string,string>>({
    premium_monthly: String(plans.find(p=>p.pricing_key==="premium_monthly")?.amount_kes ?? ""),
    premium_annual: String(plans.find(p=>p.pricing_key==="premium_annual")?.amount_kes ?? ""),
  });
  const [reasons,setReasons] = useState<Record<string,string>>({});
  const [saving,setSaving] = useState<string|null>(null);
  const [notice,setNotice] = useState<{key:string;ok:boolean;message:string}|null>(null);

  async function save(key:"premium_monthly"|"premium_annual") {
    setSaving(key);setNotice(null);
    try {
      const response=await fetch("/api/founder/premium-pricing",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pricingKey:key,amountKes:Number(values[key]),reason:reasons[key]||""})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Price could not be saved.");
      setNotice({key,ok:true,message:"Price saved and change recorded in the pricing history."});
    } catch(error) {
      setNotice({key,ok:false,message:error instanceof Error?error.message:"Price could not be saved."});
    } finally {setSaving(null);}
  }

  return <div className="grid gap-4 lg:grid-cols-2">
    {(["premium_monthly","premium_annual"] as const).map(key=>{
      const current=plans.find(p=>p.pricing_key===key);
      return <section key={key} className="rounded-2xl border border-[#e7e1d5] bg-white p-5 shadow-[0_6px_24px_rgba(30,27,20,.035)]">
        <p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9b7a3e]">Founder-controlled pricing</p>
        <h2 className="mt-2 text-lg font-bold text-[#24231e]">{labels[key]}</h2>
        <p className="mt-1 text-xs text-[#858077]">Current price: {current ? "KSh " + Number(current.amount_kes).toLocaleString("en-KE") : "Not published"}</p>
        <label className="mt-5 block text-[11px] font-semibold text-[#4c4941]">New price (KES)
          <input type="number" min="1" max="10000000" step="1" value={values[key]} onChange={e=>setValues(v=>({...v,[key]:e.target.value}))} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm outline-none focus:border-[#b99a5d]"/>
        </label>
        <label className="mt-3 block text-[11px] font-semibold text-[#4c4941]">Reason for change
          <input value={reasons[key]||""} onChange={e=>setReasons(v=>({...v,[key]:e.target.value}))} placeholder="Optional internal note" maxLength={500} className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-[#fbfaf7] px-3 text-sm outline-none focus:border-[#b99a5d]"/>
        </label>
        {notice?.key===key&&<p role="status" className={"mt-3 rounded-lg p-3 text-xs "+(notice.ok?"bg-emerald-50 text-emerald-800":"bg-amber-50 text-amber-800")}>{notice.message}</p>}
        <button type="button" disabled={saving!==null||!values[key]} onClick={()=>save(key)} className="mt-4 h-11 w-full rounded-lg bg-[#1b1b18] text-xs font-bold text-white disabled:opacity-50">{saving===key?"Saving price…":"Save Premium price"}</button>
      </section>;
    })}
  </div>;
}

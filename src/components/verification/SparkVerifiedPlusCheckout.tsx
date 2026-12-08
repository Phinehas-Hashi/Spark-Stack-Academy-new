"use client";

import { useCallback,useEffect,useState } from "react";
import { XdigitexServiceCheckout } from "@/components/student/XdigitexServiceCheckout";

type Plan = {plan_key:"monthly"|"annual";display_name:string;amount_kes:number;billing_interval:string;benefits:string[]};
type Subscription = {plan_key:string;status:string;current_period_end:string|null;benefits_snapshot?:string[]};

export function SparkVerifiedPlusCheckout({institutionId,verified}:{institutionId?:string;verified:boolean}) {
 const [plans,setPlans]=useState<Plan[]>([]);
 const [subscription,setSubscription]=useState<Subscription|null>(null);
 const [planKey,setPlanKey]=useState<"monthly"|"annual">("monthly");
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  const query=institutionId?"?institutionId="+encodeURIComponent(institutionId):"";
  const response=await fetch("/api/verification/plus-plans"+query,{credentials:"same-origin",cache:"no-store"});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"Verified Plus plans could not be loaded.");
  setPlans(data.plans??[]);setSubscription(data.subscription??null);
 },[institutionId]);
 useEffect(()=>{if(verified)void load().catch(e=>setError(e instanceof Error?e.message:"Verified Plus is unavailable."));},[verified,load]);
 if(!verified)return null;
 const selected=plans.find(plan=>plan.plan_key===planKey);
 return <section className="rounded-xl border border-[#e9e5dc] bg-white p-5 sm:p-6">
  <p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Optional subscription</p>
  <h2 className="mt-2 text-lg font-bold text-[#292820]">Verified Plus</h2>
  <p className="mt-1 text-xs leading-5 text-[#898377]">An optional subscription layered on active Basic Verified. Payment does not replace or guarantee verification approval.</p>
  {subscription?.status==="active"&&<p className="mt-3 rounded-lg bg-[#edf6ef] p-3 text-xs text-[#356846]">{subscription.plan_key} subscription active until {subscription.current_period_end?new Date(subscription.current_period_end).toLocaleDateString("en-KE"):"the current period ends"}. {subscription.benefits_snapshot?.length?"Included: "+subscription.benefits_snapshot.join(" · "):""}</p>}
  {subscription?.status==="pending"&&<p className="mt-3 rounded-lg bg-[#fff8eb] p-3 text-xs text-[#806331]">A Verified Plus payment is awaiting Founder reconciliation.</p>}
  {plans.length?<div className="mt-4 grid gap-3 md:grid-cols-2">{plans.map(plan=><button key={plan.plan_key} type="button" onClick={()=>setPlanKey(plan.plan_key)} className={"rounded-xl border p-4 text-left "+(planKey===plan.plan_key?"border-[#b18c4e] bg-[#fbf8f0]":"border-[#eee9e0]")}>
   <span className="text-[9px] font-extrabold uppercase tracking-[.16em] text-[#987638]">{plan.billing_interval==="month"?"Monthly subscription":"Annual subscription"}</span>
   <span className="mt-2 block text-xl font-semibold text-[#292820]">KSh {Number(plan.amount_kes).toLocaleString("en-KE")}</span>
   <span className="mt-1 block text-[10px] text-[#898377]">{plan.display_name}</span>
   {plan.benefits?.map((benefit,i)=><span key={i} className="mt-2 block text-[10px] text-[#6f695e]">• {benefit}</span>)}
  </button>)}</div>:<p className="mt-4 text-xs text-[#898377]">Verified Plus subscriptions are not currently available. The Founder has not activated a plan.</p>}
  {error&&<p role="alert" className="mt-3 rounded-lg bg-[#fff6f4] p-3 text-xs text-[#98473d]">{error}</p>}
  {selected&&subscription?.status!=="pending"&&<div className="mt-4 border-t border-[#eee9e0] pt-4">
   <p className="text-[10px] font-bold uppercase tracking-wide text-[#8b857a]">Pay through the Academy central XDigi link</p>
   <XdigitexServiceCheckout orderType="verification_plus" amountKes={Number(selected.amount_kes)} label={"Verified Plus "+planKey} planKey={planKey} institutionId={institutionId} successHref={institutionId?"/institution":"/student"}/>
  </div>}
  <p className="mt-3 text-[10px] leading-5 text-[#989185]">Subscriptions are one-time payments for the selected billing period. Automatic recurring renewal is not enabled.</p>
 </section>;
}

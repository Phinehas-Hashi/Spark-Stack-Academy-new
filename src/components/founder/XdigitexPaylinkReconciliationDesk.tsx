"use client";

import { useEffect,useState } from "react";

type Claim = {
 id:string;payment_transaction_id:string;provider_transaction_id:string|null;
 receipt_url:string|null;receipt_original_filename:string|null;customer_note:string;
 status:string;submitted_at:string|null;review_note:string;
 payment:{id:string;order_type:string;amount_kes:number;currency:string;metadata:Record<string,unknown>;created_at:string}|null;
 payer:{id:string;full_name:string|null;email:string|null}|null;
};

function ClaimCard({claim,onReviewed}:{claim:Claim;onReviewed:()=>void}){
 const [amount,setAmount]=useState(String(claim.payment?.amount_kes??""));
 const [note,setNote]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 async function review(action:"approve"|"reject"|"needs_information"){
  if(action==="approve"&&!confirmed){setError("Confirm that you checked the transaction in XDigi history.");return;}
  if(action==="approve"&&(!Number.isFinite(Number(amount))||Math.abs(Number(amount)-Number(claim.payment?.amount_kes??0))>0.001)){
   setError(`The verified gross amount must match this Academy order: KES ${Number(claim.payment?.amount_kes??0).toFixed(2)}. Do not approve a different amount.`);return;
  }
  setBusy(true);setError("");
  try{
   const response=await fetch("/api/founder/payments/xdigitex-paylink",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    claimId:claim.id,action,note,
    ...(action==="approve"?{verifiedAmountKes:Number(amount),verifiedCurrency:"KES",verifiedProviderStatus:"completed"}:{})
   })});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"Review could not be saved.");
   onReviewed();
  }catch(e){setError(e instanceof Error?e.message:"Review failed.");}
  finally{setBusy(false);}
 }
 return <article className="rounded-xl border border-[#e8e3d9] bg-white p-4">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><p className="text-sm font-bold text-[#292820]">{claim.payer?.full_name||claim.payer?.email||"Academy customer"}</p>
    <p className="mt-1 text-[10px] text-[#898377]">{claim.payment?.order_type||"Academy order"} · {claim.payment?.currency||"KES"} {Number(claim.payment?.amount_kes||0).toLocaleString("en-KE")} · {claim.submitted_at?new Date(claim.submitted_at).toLocaleString("en-KE"):"Submission time unavailable"}</p>
   </div>
   <span className="rounded-full bg-[#f5f1e8] px-3 py-1 text-[10px] font-bold capitalize text-[#80602c]">{claim.status.replace("_"," ")}</span>
  </div>
  <div className="mt-3 grid gap-2 sm:grid-cols-2">
   <div className="rounded-lg bg-[#faf8f3] p-3"><p className="text-[9px] font-bold uppercase tracking-wider text-[#898377]">XDigi transaction ID</p><p className="mt-1 break-all text-xs font-semibold">{claim.provider_transaction_id}</p></div>
   <div className="rounded-lg bg-[#faf8f3] p-3"><p className="text-[9px] font-bold uppercase tracking-wider text-[#898377]">Academy order ID</p><p className="mt-1 break-all text-xs">{claim.payment_transaction_id}</p></div>
  </div>
  {claim.receipt_url&&<a href={claim.receipt_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex text-xs font-bold text-[#80602c] underline">Open customer receipt · {claim.receipt_original_filename||"Receipt"}</a>}
  {claim.customer_note&&<p className="mt-2 text-xs text-[#77736b]">Customer note: {claim.customer_note}</p>}
  <div className="mt-4 space-y-3 border-t border-[#eeeae2] pt-3">
   <p className="text-xs font-bold text-[#292820]">Verify against XDigi transaction history</p>
   <label className="block text-[10px] font-semibold text-[#625d53]">Gross amount paid shown in XDigi history (KES)
    <input type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[#e2ddd2] px-3 text-xs"/>
    <span className="mt-1 block font-normal text-[#898377]">Academy order amount: KES {Number(claim.payment?.amount_kes??0).toFixed(2)}. The gross XDigi payment must match exactly.</span>
   </label>
   <label className="flex items-start gap-2 text-[10px] leading-5 text-[#625d53]"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="mt-1"/>I opened XDigi transaction history and confirmed this exact transaction ID is completed, the currency is KES, and the gross amount paid matches this Academy order. Do not compare the net wallet credit after provider fees.</label>
   <label className="block text-[10px] font-semibold text-[#625d53]">Review note / evidence source
    <textarea value={note} onChange={e=>setNote(e.target.value)} rows={2} maxLength={500} placeholder="Record the XDigi history check or reason for this decision" className="mt-1.5 w-full rounded-lg border border-[#e2ddd2] p-3 text-xs"/>
   </label>
   {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
   <div className="flex flex-wrap gap-2">
    <button type="button" disabled={busy||!confirmed} onClick={()=>review("approve")} className="rounded-lg bg-[#24231f] px-4 py-2.5 text-[10px] font-bold text-[#f3e4c3] disabled:opacity-40">{busy?"Saving…":"Verify & fulfil order"}</button>
    <button type="button" disabled={busy} onClick={()=>review("needs_information")} className="rounded-lg border border-[#d8c9a8] px-3 py-2.5 text-[10px] font-bold text-[#765b2f]">Request information</button>
    <button type="button" disabled={busy} onClick={()=>review("reject")} className="rounded-lg border border-red-200 px-3 py-2.5 text-[10px] font-bold text-red-700">Reject claim</button>
   </div>
  </div>
 </article>;
}

export function XdigitexPaylinkReconciliationDesk(){
 const [claims,setClaims]=useState<Claim[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 async function load(){
  setLoading(true);setError("");
  try{const response=await fetch("/api/founder/payments/xdigitex-paylink",{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not load reconciliation queue.");setClaims(result.claims||[]);}
  catch(e){setError(e instanceof Error?e.message:"Could not load payment claims.");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 return <section className="space-y-4 rounded-xl border border-[#d8c9a8] bg-[#fbfaf7] p-5">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Founder finance operations</p><h2 className="mt-1 text-lg font-semibold text-[#25241f]">XDigi Pay Link reconciliation</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-[#77736b]">Compare each submitted transaction ID and receipt with XDigi merchant transaction history. Verify the gross amount paid, not the net wallet credit after processing fees. Approval triggers the existing atomic Academy fulfilment routine.</p></div><button type="button" onClick={load} className="rounded-lg border border-[#d8c9a8] px-3 py-2 text-xs font-bold text-[#765b2f]">Refresh queue</button></div>
  {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
  {loading?<p className="text-xs text-[#898377]">Loading payment claims…</p>:claims.length===0?<p className="rounded-lg bg-white p-4 text-xs text-[#898377]">No payment claims are awaiting Founder review.</p>:<div className="space-y-3">{claims.map(claim=><ClaimCard key={claim.id} claim={claim} onReviewed={load}/>)}</div>}
 </section>;
}

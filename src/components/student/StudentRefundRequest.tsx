"use client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { AcademyOverlay } from "@/components/ui/academy-overlay";

const exceptions = [
  ["duplicate_payment", "I was charged more than once for the same purchase"],
  ["non_delivery", "I paid but the product or service was not delivered"],
  ["academy_error", "A verified Academy billing or technical error affected my payment or access"],
  ["academy_cancellation", "The Academy cancelled the service and no suitable alternative was provided"],
  ["legal_requirement", "Another circumstance where a refund may be required by applicable law"],
] as const;

export function StudentRefundRequest({ paymentId, maxAmount }: { paymentId:string; maxAmount:number }) {
 const [amount,setAmount]=useState(String(maxAmount)); const [reason,setReason]=useState("");
 const [exceptionType,setExceptionType]=useState(""); const [acknowledged,setAcknowledged]=useState(false);
 const [proof,setProof]=useState<File|null>(null);
 const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [notice,setNotice]=useState(""); const [open,setOpen]=useState(false);
 async function submit(){
  if(!exceptionType){setError("Select the exceptional circumstance that applies.");return;}
  if(!acknowledged){setError("Acknowledge the refund policy before submitting.");return;}
  if(!proof){setError("Attach proof of the original payment before submitting.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const form=new FormData();form.set("paymentTransactionId",paymentId);form.set("amountKes",amount);form.set("reason",reason);form.set("exceptionType",exceptionType);form.set("policyAcknowledged",String(acknowledged));form.set("proof",proof);
   const r=await fetch("/api/student/refunds",{method:"POST",body:form});
   const d=await r.json();if(!r.ok)throw new Error(d.error||"Refund request failed.");
   setNotice("Exceptional refund request submitted for Founder review. Submission does not guarantee approval.");setReason("");setProof(null);setExceptionType("");setAcknowledged(false);setOpen(false);
  }catch(e){setError(e instanceof Error?e.message:"Refund request failed.");}finally{setBusy(false);}
 }
 if(maxAmount<=0)return null;
 return <>
  <button type="button" onClick={()=>{setError("");setNotice("");setOpen(true);}} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#e3ddd1] bg-white px-3 py-2 text-[10px] font-bold text-[#625b4e] hover:bg-[#fbf8f1]">
   <RotateCcw size={13}/> Request exceptional review
  </button>
  {notice&&<p role="status" className="mt-2 text-[10px] text-emerald-700">{notice}</p>}
  <AcademyOverlay open={open} onClose={()=>!busy&&setOpen(false)} title="Request exceptional refund review"
   description={`Purchases are final by default. This form is only for the limited exceptions in the Refund Policy. Maximum available: KSh ${maxAmount.toLocaleString("en-KE")}.`} variant="drawer">
   <div className="space-y-4">
    <div className="rounded-lg border border-[#eee5d5] bg-[#fbf8f1] p-3 text-[11px] leading-5 text-[#776c57]">
      <strong>No-Return, Limited-Refund Policy:</strong> correctly delivered purchases are final. Change of mind, non-use, course dissatisfaction, incomplete learning, or unused membership time do not qualify. Only verified exceptional cases or rights required by law are considered.
      <a href="/refund-policy" target="_blank" rel="noreferrer" className="ml-1 font-bold underline">Read full policy</a>
    </div>
    <label className="block text-xs font-semibold text-[#55534c]">Exceptional circumstance
     <select value={exceptionType} onChange={e=>setExceptionType(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e8e3d9] bg-white px-3 text-sm">
      <option value="">Select the reason for review</option>
      {exceptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}
     </select>
    </label>
    <label className="block text-xs font-semibold text-[#55534c]">Requested amount (KES)
     <input type="number" min="1" max={maxAmount} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e8e3d9] bg-white px-3 text-sm outline-none focus:border-[#b28c4d]"/>
    </label>
    <label className="block text-xs font-semibold text-[#55534c]">Explain what happened
     <textarea value={reason} onChange={e=>setReason(e.target.value)} minLength={10} maxLength={1000} rows={4} placeholder="Provide dates, transaction details and why this exception applies (at least 10 characters)" className="mt-2 w-full rounded-lg border border-[#e8e3d9] bg-white px-3 py-3 text-sm outline-none focus:border-[#b28c4d]"/>
    </label>
    <label className="block text-xs font-semibold text-[#55534c]">Proof of original payment
     <input type="file" accept="image/jpeg,image/png,application/pdf" onChange={e=>setProof(e.target.files?.[0]||null)} className="mt-2 block w-full rounded-lg border border-[#e8e3d9] bg-white p-3 text-xs"/>
     <span className="mt-1 block text-[10px] font-normal text-[#898377]">JPG, PNG or PDF · Maximum 5 MB · stored privately</span>
    </label>
    <label className="flex items-start gap-2 text-[11px] leading-5 text-[#625d53]">
      <input type="checkbox" checked={acknowledged} onChange={e=>setAcknowledged(e.target.checked)} className="mt-1"/>
      <span>I have read and acknowledge the No-Return, Limited-Refund Policy. I understand that this request is subject to evidence review and Founder approval, and submission does not guarantee a refund.</span>
    </label>
    <p className="rounded-lg border border-[#eee5d5] bg-[#fbf8f1] p-3 text-[11px] leading-5 text-[#776c57]">All requests are reviewed manually by the Founder. Any provider fee deduction must be based on the actual verified transaction charge, disclosed before approval, and permitted by applicable law. No automated refund is initiated.</p>
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
    <div className="flex flex-col-reverse gap-2 border-t border-[#eee8dc] pt-4 sm:flex-row sm:justify-end">
     <button type="button" onClick={()=>setOpen(false)} disabled={busy} className="rounded-lg border border-[#e5dfd3] px-4 py-3 text-xs font-semibold text-[#625d53]">Cancel</button>
     <button type="button" onClick={()=>void submit()} disabled={busy||Number(amount)<=0||Number(amount)>maxAmount||reason.trim().length<10||!proof||!exceptionType||!acknowledged} className="rounded-lg bg-[#292a25] px-5 py-3 text-xs font-bold text-white disabled:opacity-40">{busy?"Submitting…":"Submit for Founder review"}</button>
    </div>
   </div>
  </AcademyOverlay>
 </>;
}

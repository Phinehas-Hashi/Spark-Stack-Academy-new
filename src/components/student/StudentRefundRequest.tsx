"use client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { AcademyOverlay } from "@/components/ui/academy-overlay";

export function StudentRefundRequest({ paymentId, maxAmount }: { paymentId:string; maxAmount:number }) {
 const [amount,setAmount]=useState(String(maxAmount)); const [reason,setReason]=useState("");
 const [proof,setProof]=useState<File|null>(null);
 const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [notice,setNotice]=useState(""); const [open,setOpen]=useState(false);
 async function submit(){
  if(!proof){setError("Attach proof of the original payment before submitting.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const form=new FormData();form.set("paymentTransactionId",paymentId);form.set("amountKes",amount);form.set("reason",reason);form.set("proof",proof);
   const r=await fetch("/api/student/refunds",{method:"POST",body:form});
   const d=await r.json();if(!r.ok)throw new Error(d.error||"Refund request failed.");
   setNotice("Refund request and payment proof submitted for Founder review.");setReason("");setProof(null);setOpen(false);
  }catch(e){setError(e instanceof Error?e.message:"Refund request failed.");}finally{setBusy(false);}
 }
 if(maxAmount<=0)return null;
 return <>
  <button type="button" onClick={()=>{setError("");setNotice("");setOpen(true);}} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#e3ddd1] bg-white px-3 py-2 text-[10px] font-bold text-[#625b4e] hover:bg-[#fbf8f1]">
   <RotateCcw size={13}/> Request a refund
  </button>
  {notice&&<p role="status" className="mt-2 text-[10px] text-emerald-700">{notice}</p>}
  <AcademyOverlay open={open} onClose={()=>!busy&&setOpen(false)} title="Request a payment refund"
   description={`Submit your refund request with proof of the original payment. Maximum available: KSh ${maxAmount.toLocaleString("en-KE")}.`} variant="drawer">
   <div className="space-y-4">
    <label className="block text-xs font-semibold text-[#55534c]">Requested amount (KES)
     <input type="number" min="1" max={maxAmount} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e8e3d9] bg-white px-3 text-sm outline-none focus:border-[#b28c4d]"/>
    </label>
    <label className="block text-xs font-semibold text-[#55534c]">Reason for the request
     <textarea value={reason} onChange={e=>setReason(e.target.value)} minLength={10} maxLength={1000} rows={4} placeholder="Explain why you are requesting a refund (at least 10 characters)" className="mt-2 w-full rounded-lg border border-[#e8e3d9] bg-white px-3 py-3 text-sm outline-none focus:border-[#b28c4d]"/>
    </label>
    <label className="block text-xs font-semibold text-[#55534c]">Proof of original payment
     <input type="file" accept="image/jpeg,image/png,application/pdf" onChange={e=>setProof(e.target.files?.[0]||null)} className="mt-2 block w-full rounded-lg border border-[#e8e3d9] bg-white p-3 text-xs"/>
     <span className="mt-1 block text-[10px] font-normal text-[#898377]">JPG, PNG or PDF · Maximum 5 MB · stored privately</span>
    </label>
    <p className="rounded-lg border border-[#eee5d5] bg-[#fbf8f1] p-3 text-[11px] leading-5 text-[#776c57]">Refunds are processed manually. The Founder verifies the payment and any actual non-refundable provider charge. You will be shown the verified fee deduction and net refund before approval. No automated refund is initiated.</p>
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
    <div className="flex flex-col-reverse gap-2 border-t border-[#eee8dc] pt-4 sm:flex-row sm:justify-end">
     <button type="button" onClick={()=>setOpen(false)} disabled={busy} className="rounded-lg border border-[#e5dfd3] px-4 py-3 text-xs font-semibold text-[#625d53]">Cancel</button>
     <button type="button" onClick={()=>void submit()} disabled={busy||Number(amount)<=0||Number(amount)>maxAmount||reason.trim().length<10||!proof} className="rounded-lg bg-[#292a25] px-5 py-3 text-xs font-bold text-white disabled:opacity-40">{busy?"Submitting…":"Submit refund request"}</button>
    </div>
   </div>
  </AcademyOverlay>
 </>;
}

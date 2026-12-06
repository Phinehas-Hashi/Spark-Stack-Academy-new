"use client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { AcademyOverlay } from "@/components/ui/academy-overlay";

export function StudentRefundRequest({ paymentId, maxAmount }: { paymentId:string; maxAmount:number }) {
 const [amount,setAmount]=useState(String(maxAmount)); const [reason,setReason]=useState("");
 const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [notice,setNotice]=useState(""); const [open,setOpen]=useState(false);
 async function submit(){
  setBusy(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/student/refunds",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({paymentTransactionId:paymentId,amountKes:Number(amount),reason})});
   const d=await r.json();if(!r.ok)throw new Error(d.error||"Refund request failed.");
   setNotice("Refund request submitted for Founder review.");setReason("");setOpen(false);
  }catch(e){setError(e instanceof Error?e.message:"Refund request failed.");}finally{setBusy(false);}
 }
 if(maxAmount<=0)return null;
 return <>
  <button type="button" onClick={()=>{setError("");setNotice("");setOpen(true);}} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#e3ddd1] bg-white px-3 py-2 text-[10px] font-bold text-[#625b4e] hover:bg-[#fbf8f1]">
   <RotateCcw size={13}/> Request a refund
  </button>
  {notice&&<p role="status" className="mt-2 text-[10px] text-emerald-700">{notice}</p>}
  <AcademyOverlay open={open} onClose={()=>!busy&&setOpen(false)} title="Request a payment refund"
   description={`Submit a refund request for review. The maximum amount available for this transaction is KSh ${maxAmount.toLocaleString("en-KE")}.`} variant="drawer">
   <div className="space-y-4">
    <label className="block text-xs font-semibold text-[#55534c]">Requested amount (KES)
     <input type="number" min="1" max={maxAmount} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-[#e8e3d9] bg-white px-3 text-sm outline-none focus:border-[#b28c4d]"/>
    </label>
    <label className="block text-xs font-semibold text-[#55534c]">Reason for the request
     <textarea value={reason} onChange={e=>setReason(e.target.value)} minLength={10} maxLength={1000} rows={5} placeholder="Explain why you are requesting a refund (at least 10 characters)" className="mt-2 w-full rounded-lg border border-[#e8e3d9] bg-white px-3 py-3 text-sm outline-none focus:border-[#b28c4d]"/>
    </label>
    <p className="rounded-lg border border-[#eee5d5] bg-[#fbf8f1] p-3 text-[11px] leading-5 text-[#776c57]">Submitting a request does not guarantee a refund. The request is sent to the Founder for review; this form does not initiate a payment reversal.</p>
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
    <div className="flex flex-col-reverse gap-2 border-t border-[#eee8dc] pt-4 sm:flex-row sm:justify-end">
     <button type="button" onClick={()=>setOpen(false)} disabled={busy} className="rounded-lg border border-[#e5dfd3] px-4 py-3 text-xs font-semibold text-[#625d53]">Cancel</button>
     <button type="button" onClick={()=>void submit()} disabled={busy||Number(amount)<=0||Number(amount)>maxAmount||reason.trim().length<10} className="rounded-lg bg-[#292a25] px-5 py-3 text-xs font-bold text-white disabled:opacity-40">{busy?"Submitting…":"Submit refund request"}</button>
    </div>
   </div>
  </AcademyOverlay>
 </>;
}

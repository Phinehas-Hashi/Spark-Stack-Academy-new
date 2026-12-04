"use client";
import { useState } from "react";
import { MpesaPaidServiceCheckout } from "@/components/student/MpesaPaidServiceCheckout";
export function CertificateReplacementPanel({ certificateId, amountKes, canCheckout, existingRequest }: {
 certificateId: string; amountKes: number; canCheckout: boolean;
 existingRequest?: { id: string; status: string } | null;
}) {
 const [reason,setReason]=useState("");
 const [request,setRequest]=useState(existingRequest||null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError("");
  try{
   const r=await fetch("/api/student/certificates/replacement",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({certificateId,reason})});
   const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not submit replacement request.");
   setRequest(d.request);setReason("");
  }catch(e){setError(e instanceof Error?e.message:"Could not submit replacement request.");}
  finally{setBusy(false);}
 }

 return <div className="mt-4 border-t border-[#eeeae2] pt-4">
  <p className="text-xs font-semibold">{request?.status==="completed"?"Request another replacement":"Need a replacement?"}</p>{request?.status==="completed"&&<p className="mt-2 text-[10px] text-emerald-700">Your previous replacement is complete. You can submit another request if needed.</p>}
  {request?.status==="requested"?<div className="mt-2"><p className="text-[10px] text-[#77736b]">Replacement request submitted. The new certificate will be issued after payment confirmation.</p>
   {canCheckout?<MpesaPaidServiceCheckout serviceType="certificate_replacement" itemId={request.id} amountKes={amountKes} successHref="/student/certificates" label="replacement certificate"/>:<p className="mt-2 text-[10px] text-[#898377]">Replacement checkout is awaiting Founder approval and activation.</p>}
  </div>:<form onSubmit={submit} className="mt-2 space-y-2">
   <textarea value={reason} onChange={e=>setReason(e.target.value)} required minLength={10} maxLength={500} rows={2} placeholder="Explain why the certificate needs replacement (10–500 characters)." className="w-full rounded-lg border border-[#e4dfd4] bg-white p-3 text-xs"/>
   {error&&<p role="alert" className="text-[10px] text-red-700">{error}</p>}
   <button disabled={busy||reason.trim().length<10} className="rounded-lg border border-[#d9d1c2] px-3 py-2 text-[10px] font-bold disabled:opacity-50">{busy?"Submitting…":"Request replacement"}</button>
  </form>}
 </div>;
}

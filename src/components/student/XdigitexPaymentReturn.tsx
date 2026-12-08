"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Status = "loading" | "pending" | "succeeded" | "failed" | "cancelled" | "reconciliation_required" | "missing";

export function XdigitexPaymentReturn() {
  const [reference,setReference]=useState("");
  const [returnHref,setReturnHref]=useState("/student");
  const [status,setStatus]=useState<Status>("loading");
  const [message,setMessage]=useState("Checking payment status.");
  const [paylinkPaymentId,setPaylinkPaymentId]=useState("");
  const [claimStatus,setClaimStatus]=useState("");
  const [transactionId,setTransactionId]=useState("");
  const [receipt,setReceipt]=useState<File|null>(null);
  const [note,setNote]=useState("");

  async function refresh(ref:string){
    try{
      const response=await fetch("/api/payments/xdigitex/status?reference="+encodeURIComponent(ref),{cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Payment status could not be checked.");
      if(result.status==="succeeded"||result.status==="duplicate"){setStatus("succeeded");setMessage("Payment confirmed. Your Academy order has been fulfilled.");}
      else if(result.status==="failed"||result.status==="cancelled"){setStatus(result.status);setMessage("The provider reports that this payment did not complete.");}
      else if(result.status==="reconciliation_required"){setStatus("reconciliation_required");setMessage("This payment requires Academy reconciliation. Do not submit another payment for the same order.");}
      else{setStatus("pending");setMessage("Payment is not yet final. You can check again shortly.");}
    }catch(error){setStatus("pending");setMessage(error instanceof Error?error.message:"Payment status is temporarily unavailable.");}
  }

  async function refreshPaylink(paymentId:string){
    try{
      const response=await fetch("/api/payments/xdigitex/claim?paymentId="+encodeURIComponent(paymentId),{cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Payment claim status could not be checked.");
      setClaimStatus(result.claim?.status||"awaiting_payment");
      if(result.payment?.status==="succeeded"||result.claim?.status==="approved"){
        setStatus("succeeded");setMessage("Founder verification is complete. Your Academy order has been fulfilled.");
        window.sessionStorage.removeItem("xdigitex-paylink-payment-id");
        window.sessionStorage.removeItem("xdigitex-paylink-return-href");
        window.sessionStorage.removeItem("xdigitex-paylink-scope");
      }else if(result.claim?.status==="submitted"){
        setStatus("pending");setMessage("Your transaction ID and receipt are awaiting Founder verification against XDigi transaction history.");
      }else if(result.claim?.status==="needs_information"){
        setStatus("pending");setMessage(result.claim.review_note||"The Founder needs additional payment information.");
      }else if(result.claim?.status==="rejected"){
        setStatus("reconciliation_required");setMessage(result.claim.review_note||"The payment claim was rejected. Contact Academy support.");
        window.sessionStorage.removeItem("xdigitex-paylink-payment-id");
        window.sessionStorage.removeItem("xdigitex-paylink-return-href");
      }else{
        setStatus("pending");setMessage("Submit your XDigi transaction ID and emailed receipt to request payment verification.");
      }
    }catch(error){setStatus("pending");setMessage(error instanceof Error?error.message:"Payment claim status is temporarily unavailable.");}
  }

  async function submitProof(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!paylinkPaymentId||!receipt)return;
    setStatus("loading");setMessage("Submitting payment proof…");
    const form=new FormData();
    form.set("paymentId",paylinkPaymentId);form.set("transactionId",transactionId.trim());
    form.set("receipt",receipt);form.set("note",note);
    try{
      const response=await fetch("/api/payments/xdigitex/claim",{method:"POST",body:form});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Payment proof could not be submitted.");
      setClaimStatus("submitted");setStatus("pending");setMessage("Receipt submitted. Access remains locked until the Founder verifies the transaction.");
    }catch(error){setStatus("pending");setMessage(error instanceof Error?error.message:"Payment proof could not be submitted.");}
  }

  useEffect(()=>{
    const queryPaylinkId=new URLSearchParams(window.location.search).get("paymentId")||"";
    const paylinkId=queryPaylinkId||sessionStorage.getItem("xdigitex-paylink-payment-id")||"";
    const paylinkHref=sessionStorage.getItem("xdigitex-paylink-return-href")||"";
    const stored=sessionStorage.getItem("xdigitex:last-reference")||"";
    const savedHref=sessionStorage.getItem("xdigitex:last-return-href")||"";
    if(queryPaylinkId)setReturnHref("/student/payments");
    else if(paylinkHref.startsWith("/")&&!paylinkHref.startsWith("//"))setReturnHref(paylinkHref);
    else if(savedHref.startsWith("/")&&!savedHref.startsWith("//"))setReturnHref(savedHref);
    if(paylinkId){setPaylinkPaymentId(paylinkId);void refreshPaylink(paylinkId);return;}
    if(!stored){setStatus("missing");setMessage("No recent XDigi payment order was found in this browser session. Return to the Academy checkout page to submit proof.");return;}
    setReference(stored);void refresh(stored);
  },[]);

  if(paylinkPaymentId)return <section className="mx-auto mt-10 max-w-xl rounded-2xl border border-[#e9e4da] bg-white p-6 shadow-sm">
    <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Spark Stack Academy payments</p>
    <h1 className="mt-2 text-xl font-semibold text-[#28251e]">Submit XDigi payment proof</h1>
    <p className="mt-3 text-sm leading-6 text-[#77736b]">{message}</p>
    <p className="mt-3 break-all rounded-lg bg-[#faf8f3] p-3 text-[11px] text-[#746b5b]">Academy order: {paylinkPaymentId}</p>
    {(claimStatus==="awaiting_payment"||claimStatus==="needs_information")&&<form onSubmit={submitProof} className="mt-4 space-y-3">
      <label className="block text-xs font-semibold text-[#4c4941]">XDigi transaction ID
        <input value={transactionId} onChange={e=>setTransactionId(e.target.value)} required minLength={4} maxLength={100} pattern="[A-Za-z0-9_-]{4,100}" className="mt-1.5 h-11 w-full rounded-lg border border-[#e4dfd4] bg-white px-3 text-sm"/>
      </label>
      <label className="block text-xs font-semibold text-[#4c4941]">Emailed XDigi receipt
        <input type="file" required accept="image/jpeg,image/png,application/pdf" onChange={e=>setReceipt(e.target.files?.[0]||null)} className="mt-1.5 block w-full text-xs"/>
        <span className="mt-1 block text-[10px] font-normal text-[#898377]">JPG, PNG or PDF · maximum 5 MB</span>
      </label>
      <label className="block text-xs font-semibold text-[#4c4941]">Additional note (optional)
        <textarea value={note} onChange={e=>setNote(e.target.value)} rows={2} maxLength={500} className="mt-1.5 w-full rounded-lg border border-[#e4dfd4] p-3 text-xs"/>
      </label>
      <button disabled={status==="loading"} className="w-full rounded-lg bg-[#dfc27f] px-4 py-3 text-xs font-bold text-[#211b10]">Submit payment proof</button>
    </form>}
    {claimStatus==="submitted"&&<p className="mt-4 rounded-lg bg-[#faf8f3] p-3 text-xs font-semibold text-[#725a30]">Proof submitted. Await Founder verification.</p>}
    {status==="succeeded"&&<p className="mt-4 rounded-lg bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">Payment verified.</p>}
    <button type="button" onClick={()=>void refreshPaylink(paylinkPaymentId)} className="mt-4 rounded-lg border border-[#d8c9a8] px-4 py-3 text-xs font-bold text-[#765b2f]">Refresh payment status</button>
    <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold"><Link href={returnHref} className="text-[#8b6d38] underline">Return to Academy checkout</Link><Link href="/student" className="text-[#8b6d38] underline">Student dashboard</Link></div>
  </section>;

  return <section className="mx-auto mt-10 max-w-xl rounded-2xl border border-[#e9e4da] bg-white p-6 shadow-sm">
    <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Spark Stack Academy payments</p>
    <h1 className="mt-2 text-xl font-semibold text-[#28251e]">Payment confirmation</h1>
    <p className="mt-3 text-sm leading-6 text-[#77736b]">{message}</p>
    {reference&&<p className="mt-3 break-all rounded-lg bg-[#faf8f3] p-3 text-[11px] text-[#746b5b]">Reference: {reference}</p>}
    {status==="loading"&&<p className="mt-4 text-xs text-[#77736b]">Checking…</p>}
    {status==="pending"&&reference&&<button type="button" onClick={()=>void refresh(reference)} className="mt-5 rounded-lg bg-[#1b1b18] px-4 py-3 text-xs font-bold text-white">Refresh payment status</button>}
    {status==="succeeded"&&<p className="mt-4 rounded-lg bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">Confirmed</p>}
    {status==="reconciliation_required"&&<p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs font-semibold text-amber-900">Reconciliation required</p>}
    <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold"><Link href={returnHref} className="text-[#8b6d38] underline">Continue to Academy</Link><Link href="/student" className="text-[#8b6d38] underline">Student dashboard</Link></div>
  </section>;
}

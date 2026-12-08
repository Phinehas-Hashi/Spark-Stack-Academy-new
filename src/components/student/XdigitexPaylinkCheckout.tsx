"use client";

import { useEffect, useState } from "react";

type State = "idle" | "creating" | "awaiting_payment" | "submitting" | "submitted" | "needs_information" | "approved" | "rejected";

export function XdigitexPaylinkCheckout({
  endpoint, payload, amountKes, label, successHref,
}: {
  endpoint: string;
  payload: Record<string, unknown>;
  amountKes: number;
  label: string;
  successHref: string;
}) {
  const [state,setState]=useState<State>("idle");
  const [paymentId,setPaymentId]=useState("");
  const [paymentUrl,setPaymentUrl]=useState("");
  const [amount,setAmount]=useState(amountKes);
  const [transactionId,setTransactionId]=useState("");
  const [receipt,setReceipt]=useState<File|null>(null);
  const [note,setNote]=useState("");
  const [message,setMessage]=useState("");
  const sessionScope=endpoint+":"+JSON.stringify(payload);

  useEffect(()=>{
    const saved=window.sessionStorage.getItem("xdigitex-paylink-payment-id");
    const savedHref=window.sessionStorage.getItem("xdigitex-paylink-return-href");
    const savedScope=window.sessionStorage.getItem("xdigitex-paylink-scope");
    if(!saved||savedHref!==successHref||savedScope!==sessionScope)return;
    setPaymentId(saved);
    setPaymentUrl("https://pay.xdigitex.space/pay/QFYr3S8sbV");
    void (async()=>{
      try{
        const response=await fetch("/api/payments/xdigitex/claim?paymentId="+encodeURIComponent(saved),{cache:"no-store"});
        const result=await response.json();
        if(!response.ok)return;
        setAmount(Number(result.payment?.amountKes)||amountKes);
        if(result.payment?.status==="succeeded"||result.claim?.status==="approved"){
          setState("approved");
          window.sessionStorage.removeItem("xdigitex-paylink-payment-id");
          window.sessionStorage.removeItem("xdigitex-paylink-return-href");
          window.sessionStorage.removeItem("xdigitex-paylink-scope");
        }
        else if(result.claim?.status==="submitted")setState("submitted");
        else if(result.claim?.status==="needs_information")setState("needs_information");
        else if(result.claim?.status==="rejected")setState("rejected");
        else setState("awaiting_payment");
      }catch{setState("awaiting_payment");}
    })();
  },[amountKes,successHref,sessionScope]);

  async function start(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setState("creating");setMessage("");
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload,idempotencyKey:crypto.randomUUID()})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Could not prepare the Academy payment.");
      if(!result.paymentId)throw new Error("The Academy payment order was not returned.");
      setPaymentId(result.paymentId);setPaymentUrl(result.paymentUrl||"");
      setAmount(Number(result.amountKes)||amountKes);
      window.sessionStorage.setItem("xdigitex-paylink-payment-id",result.paymentId);
      window.sessionStorage.setItem("xdigitex-paylink-return-href",successHref);
      window.sessionStorage.setItem("xdigitex-paylink-scope",sessionScope);
      if(!result.paymentUrl&&result.claimStatus){
        const nextState:State=result.claimStatus==="submitted"?"submitted":result.claimStatus==="needs_information"?"needs_information":result.claimStatus==="approved"?"approved":result.claimStatus==="rejected"?"rejected":"awaiting_payment";
        setState(nextState);
        setMessage(result.message||"This Academy order already has a payment claim.");
        if(nextState==="approved"||nextState==="rejected"){
          window.sessionStorage.removeItem("xdigitex-paylink-payment-id");
          window.sessionStorage.removeItem("xdigitex-paylink-return-href");
          window.sessionStorage.removeItem("xdigitex-paylink-scope");
        }
        return;
      }
      if(!result.paymentUrl)throw new Error("The central payment link was not returned.");
      setState("awaiting_payment");
      setMessage(result.message||"Open XDigi checkout, complete payment, then submit your transaction ID and receipt here.");
    }catch(error){setState("idle");setMessage(error instanceof Error?error.message:"Could not prepare checkout.");}
  }

  async function refresh(){
    if(!paymentId)return;
    try{
      const response=await fetch("/api/payments/xdigitex/claim?paymentId="+encodeURIComponent(paymentId),{cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Payment status could not be checked.");
      if(result.payment?.status==="succeeded"||result.claim?.status==="approved"){
        setState("approved");setMessage("Payment verified. Your Academy service is now available.");
        window.sessionStorage.removeItem("xdigitex-paylink-payment-id");
        window.sessionStorage.removeItem("xdigitex-paylink-return-href");
        window.sessionStorage.removeItem("xdigitex-paylink-scope");
      }else if(result.claim?.status==="needs_information"){
        setState("needs_information");setMessage(result.claim.review_note||"The Founder needs additional information.");
      }else if(result.claim?.status==="rejected"){
        setState("rejected");setMessage(result.claim.review_note||"This payment claim was rejected. Contact Academy support.");
        window.sessionStorage.removeItem("xdigitex-paylink-payment-id");
        window.sessionStorage.removeItem("xdigitex-paylink-return-href");
        window.sessionStorage.removeItem("xdigitex-paylink-scope");
      }else if(result.claim?.status==="submitted"){
        setState("submitted");setMessage("Your proof is awaiting Founder verification against XDigi transaction history.");
      }else{
        setState("awaiting_payment");setMessage("Payment is still awaiting proof submission.");
      }
    }catch(error){setMessage(error instanceof Error?error.message:"Payment status could not be checked.");}
  }

  async function submitProof(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!paymentId||!receipt)return;
    setState("submitting");setMessage("");
    try{
      const form=new FormData();
      form.set("paymentId",paymentId);form.set("transactionId",transactionId.trim());
      form.set("receipt",receipt);form.set("note",note);
      const response=await fetch("/api/payments/xdigitex/claim",{method:"POST",body:form});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Payment proof could not be submitted.");
      setState("submitted");setMessage(result.message||"Proof submitted for verification.");
    }catch(error){setState("awaiting_payment");setMessage(error instanceof Error?error.message:"Payment proof could not be submitted.");}
  }

  if(state==="approved")return <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
    <p className="text-sm font-bold text-emerald-900">Payment verified</p><p className="mt-1 text-xs text-emerald-800">{message}</p>
    <a href={successHref} className="mt-3 inline-flex rounded-lg bg-[#1b1b18] px-4 py-2.5 text-xs font-bold text-white">Continue</a>
  </div>;

  if(state==="idle"||state==="creating")return <form onSubmit={start} className="mt-5 space-y-3">
    <p className="text-xs leading-5 text-[#77736b]">Pay securely through XDigi. The payment method is selected on the XDigi checkout page.</p>
    {message&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{message}</p>}
    <button disabled={state==="creating"} className="h-11 w-full rounded-lg bg-[#dfc27f] text-xs font-bold text-[#211b10] disabled:opacity-60">
      {state==="creating"?"Preparing payment…":"Continue to XDigi · KSh "+amountKes.toLocaleString("en-KE")+" · "+label}
    </button>
    <p className="text-[10px] leading-4 text-[#969086]">Your order remains locked until the transaction is verified.</p>
  </form>;

  return <section className="mt-4 space-y-3 rounded-xl border border-[#e9e4da] bg-[#faf8f3] p-4">
    <div><p className="text-sm font-bold text-[#28251e]">XDigi payment · KSh {amount.toLocaleString("en-KE")}</p>
      <p className="mt-1 text-xs leading-5 text-[#77736b]">Enter this exact amount on XDigi checkout. Choose your preferred payment method there. Pay once for this order. After paying, return to the Academy using the XDigi redirect or your browser back button, then submit the transaction ID and emailed receipt. If you are unsure whether payment completed, check your XDigi transaction history before paying again.</p></div>
    {paymentUrl&&state==="awaiting_payment"&&<a href={paymentUrl} target="_self" className="inline-flex rounded-lg bg-[#1b1b18] px-4 py-3 text-xs font-bold text-white">Open secure XDigi checkout</a>}
    <p className="break-all text-[10px] text-[#898377]">Academy order: {paymentId}</p>
    <p className="text-[10px] leading-4 text-amber-800">Do not make multiple payments for the same Academy order. A duplicate payment requires manual support and reconciliation.</p>
    {state==="submitting"&&<p className="text-xs font-semibold text-[#725a30]">Submitting your receipt securely…</p>}
    {(state==="awaiting_payment"||state==="needs_information")&&<form onSubmit={submitProof} className="space-y-3 border-t border-[#e5dfd3] pt-3">
      <label className="block text-xs font-semibold text-[#4c4941]">XDigi transaction ID
        <input value={transactionId} onChange={e=>setTransactionId(e.target.value)} required minLength={4} maxLength={100} pattern="[A-Za-z0-9_-]{4,100}" className="mt-1.5 h-11 w-full rounded-lg border border-[#e4dfd4] bg-white px-3 text-sm" placeholder="Enter transaction ID from XDigi receipt"/>
      </label>
      <label className="block text-xs font-semibold text-[#4c4941]">XDigi emailed receipt
        <input type="file" required accept="image/jpeg,image/png,application/pdf" onChange={e=>setReceipt(e.target.files?.[0]||null)} className="mt-1.5 block w-full text-xs"/>
        <span className="mt-1 block text-[10px] font-normal text-[#898377]">JPG, PNG or PDF · maximum 5 MB</span>
      </label>
      <label className="block text-xs font-semibold text-[#4c4941]">Additional note (optional)
        <textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={500} rows={2} className="mt-1.5 w-full rounded-lg border border-[#e4dfd4] bg-white p-3 text-xs" placeholder="Any detail that helps us locate the transaction"/>
      </label>
      <button className="w-full rounded-lg bg-[#dfc27f] px-4 py-3 text-xs font-bold text-[#211b10]">Submit payment proof</button>
    </form>}
    {(state==="submitted"||state==="rejected")&&<p className="text-xs text-[#77736b]">{message}</p>}
    {state==="submitted"&&<p className="text-xs font-semibold text-[#725a30]">Awaiting Founder verification. Do not make another payment for this order.</p>}
    {state==="needs_information"&&<p className="text-xs text-amber-800">{message}</p>}
    {message&&state!=="submitted"&&state!=="needs_information"&&<p role="status" className="text-xs text-[#77736b]">{message}</p>}
    <button type="button" onClick={refresh} className="rounded-lg border border-[#d8c9a8] px-4 py-2.5 text-xs font-bold text-[#765b2f]">Refresh payment status</button>
  </section>;
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Download, LockKeyhole } from "lucide-react";
import { XdigitexServiceCheckout } from "@/components/student/XdigitexServiceCheckout";

type Product = {
  id:string; title:string; slug:string; description:string; category:string;
  price_kes:number; currency:string; file_mime_type:string; file_size_bytes:number;
};
type CheckoutState = "idle"|"starting"|"pending"|"succeeded";

const categories:Record<string,string>={workbook:"Workbook",study_guide:"Study guide",template:"Template",revision_material:"Revision material",educational_resource:"Educational resource",other:"Learning resource"};

export function DigitalProductDetail({slug}:{slug:string}) {
  const [product,setProduct]=useState<Product|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [phone,setPhone]=useState("");
  const [state,setState]=useState<CheckoutState>("idle");
  const [checkoutId,setCheckoutId]=useState("");
  const [message,setMessage]=useState("");
  const [working,setWorking]=useState(false);

  useEffect(()=>{
    let active=true;
    fetch("/api/student/digital-products?slug="+encodeURIComponent(slug),{cache:"no-store"})
      .then(async response=>{const payload=await response.json();if(!response.ok)throw new Error(payload.error||"This resource is unavailable.");return payload.product as Product;})
      .then(value=>{if(active)setProduct(value);})
      .catch(cause=>{if(active)setError(cause instanceof Error?cause.message:"This resource is unavailable.");})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[slug]);

  async function claimFree(){
    if(!product||working)return;
    setWorking(true);setError("");setMessage("");
    try{
      const response=await fetch("/api/student/digital-products/claim",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:product.id})});
      const payload=await response.json();if(!response.ok)throw new Error(payload.error||"The free resource could not be claimed.");
      setMessage(payload.message||"Resource added to your library.");setState("succeeded");
    }catch(cause){setError(cause instanceof Error?cause.message:"The free resource could not be claimed.");}
    finally{setWorking(false);}
  }

  async function startCheckout(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();if(!product||working)return;
    setWorking(true);setError("");setMessage("");setState("starting");
    try{
      const response=await fetch("/api/payments/mpesa/digital-product",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:product.id,phone,idempotencyKey:crypto.randomUUID()})});
      const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Checkout could not be started.");
      setCheckoutId(payload.checkoutRequestId);setMessage(payload.message||"Approve the M-Pesa prompt on your phone.");setState("pending");
    }catch(cause){setState("idle");setError(cause instanceof Error?cause.message:"Checkout could not be started.");}
    finally{setWorking(false);}
  }

  async function checkPayment(){
    if(!checkoutId||working)return;
    setWorking(true);setError("");
    try{
      const response=await fetch("/api/payments/mpesa/status?checkoutRequestId="+encodeURIComponent(checkoutId),{cache:"no-store"});
      const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Payment status could not be checked.");
      if(payload.status==="succeeded"){setState("succeeded");setMessage("Payment confirmed. Your resource is now in the digital library.");}
      else if(payload.status==="failed"||payload.status==="cancelled"){setState("idle");setMessage("The payment was not completed. You can start a new checkout.");}
      else setMessage("Safaricom confirmation is still pending. Check again shortly.");
    }catch(cause){setError(cause instanceof Error?cause.message:"Payment status could not be checked.");}
    finally{setWorking(false);}
  }

  if(loading)return <div className="rounded-2xl border border-[#e9e4da] bg-white p-8 text-sm text-[#77736b]">Loading resource details…</div>;
  if(error&&!product)return <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">{error}</div>;
  if(!product)return null;

  const isFree=Number(product.price_kes)===0;
  const price=isFree?"Free":"KSh "+Number(product.price_kes).toLocaleString("en-KE");

  return <div className="space-y-5">
    <Link href="/student/digital-products" className="inline-flex items-center gap-2 text-xs font-semibold text-[#80602c] hover:text-[#4f3b1d]"><ArrowLeft size={14}/> Back to digital marketplace</Link>
    <section className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
      <article className="rounded-2xl border border-[#e7e2d8] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#f5f0e5] px-3 py-1.5 text-[9px] font-bold uppercase tracking-wide text-[#755a2e]">{categories[product.category]||"Learning resource"}</span><span className="rounded-full bg-[#f1f2ee] px-3 py-1.5 text-[9px] font-bold text-[#5e6255]">{product.file_mime_type.split("/").pop()?.toUpperCase()}</span></div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#25241f] sm:text-3xl">{product.title}</h1>
        <p className="mt-5 whitespace-pre-line text-sm leading-7 text-[#69665e]">{product.description}</p>
        <div className="mt-8 border-t border-[#eeeae2] pt-5"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8b857a]">What happens after checkout?</p><ul className="mt-3 space-y-2 text-xs leading-5 text-[#69665e]"><li>• The Academy verifies the M-Pesa payment callback.</li><li>• The resource is added to your private digital library.</li><li>• Downloads use a secure link that expires after two minutes.</li></ul></div>
      </article>
      <aside className="h-fit rounded-2xl border border-[#e7e2d8] bg-white p-6 shadow-[0_8px_28px_rgba(35,32,24,.035)]">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8b857a]">Resource price</p>
        <p className="mt-2 text-3xl font-bold tracking-tight text-[#25241f]">{price}</p>
        <div className="mt-5 flex items-center gap-2 rounded-xl bg-[#f7f6f2] p-3 text-[10px] leading-5 text-[#6e6a60]"><LockKeyhole size={15} className="shrink-0 text-[#8b6a36]"/> Private delivery. Your download is available only to your account.</div>
        {state==="succeeded" ? <div className="mt-5 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><div className="flex items-center gap-2 text-emerald-900"><CheckCircle2 size={17}/><p className="text-xs font-bold">Resource access confirmed</p></div><p className="text-[11px] leading-5 text-emerald-800">{message}</p><Link href="/student/digital-library" className="inline-flex items-center gap-2 rounded-lg bg-[#24251f] px-4 py-3 text-xs font-bold text-white hover:bg-[#42433a]">Open digital library <Download size={14}/></Link></div>
        : isFree ? <button type="button" disabled={working} onClick={()=>void claimFree()} className="mt-5 min-h-11 w-full rounded-xl bg-[#292a24] px-4 py-3 text-xs font-bold text-white hover:bg-[#45463d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b18d4c] disabled:cursor-not-allowed disabled:opacity-60">{working?"Adding resource…":"Add free resource to library"}</button>
        : state==="pending" ? <div className="mt-5 space-y-3 rounded-xl border border-[#e8e3d9] bg-[#faf8f3] p-4"><p className="text-xs font-bold text-[#302f29]">Waiting for M-Pesa confirmation</p><p className="text-[11px] leading-5 text-[#77736b]">{message}</p><button type="button" disabled={working} onClick={()=>void checkPayment()} className="min-h-11 w-full rounded-lg bg-[#292a24] px-4 py-3 text-xs font-bold text-white hover:bg-[#45463d] disabled:opacity-60">{working?"Checking…":"Check payment status"}</button></div>
        : <form onSubmit={startCheckout} className="mt-5 space-y-3"><label className="block text-[10px] font-bold text-[#555148]">M-Pesa phone number<input required inputMode="tel" value={phone} onChange={event=>setPhone(event.target.value)} placeholder="0712 345 678" className="mt-2 min-h-11 w-full rounded-lg border border-[#ded8cc] bg-white px-3 text-sm text-[#292820] outline-none focus:border-[#a9874b]"/></label><button type="submit" disabled={working} className="min-h-11 w-full rounded-xl bg-[#d7b66f] px-4 py-3 text-xs font-extrabold text-[#211b10] hover:bg-[#e4c985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8a6b35] disabled:cursor-not-allowed disabled:opacity-60">{working?"Starting checkout…":"Pay with M-Pesa · "+price}</button><p className="text-[10px] leading-5 text-[#8b857a]">A payment prompt will be sent to your phone. Do not close this page until you check the payment status.</p></form>}
        {!isFree && state !== "succeeded" && <div className="mt-4 border-t border-[#eeeae2] pt-3"><p className="text-[10px] font-bold uppercase tracking-wide text-[#8b857a]">Card or mobile money · Xdigitex</p><XdigitexServiceCheckout orderType="digital_product" itemId={product.id} amountKes={Number(product.price_kes)} label="digital resource" successHref="/student/digital-library"/></div>}
        {error&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-[11px] leading-5 text-red-800">{error}</p>}
      </aside>
    </section>
  </div>;
}

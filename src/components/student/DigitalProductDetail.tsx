"use client";

import Link from "next/link";
import { useEffect,useState } from "react";
import { ArrowLeft,CheckCircle2,Download,LockKeyhole } from "lucide-react";
import { XdigitexServiceCheckout } from "@/components/student/XdigitexServiceCheckout";

type Product={id:string;title:string;slug:string;description:string;category:string;price_kes:number;currency:string;file_mime_type:string;file_size_bytes:number};
const categories:Record<string,string>={workbook:"Workbook",study_guide:"Study guide",template:"Template",revision_material:"Revision material",educational_resource:"Educational resource",other:"Learning resource"};

export function DigitalProductDetail({slug}:{slug:string}) {
 const [product,setProduct]=useState<Product|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [working,setWorking]=useState(false);
 const [claimed,setClaimed]=useState(false);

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
   setMessage(payload.message||"Resource added to your library.");setClaimed(true);
  }catch(cause){setError(cause instanceof Error?cause.message:"The free resource could not be claimed.");}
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
    <div className="mt-8 border-t border-[#eeeae2] pt-5"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8b857a]">What happens after checkout?</p><ul className="mt-3 space-y-2 text-xs leading-5 text-[#69665e]"><li>• Complete payment through the central XDigi Pay Link used by the Academy.</li><li>• Submit the XDigi transaction ID and emailed receipt.</li><li>• The Founder verifies the transaction history before the resource is added to your private digital library.</li><li>• Downloads use a secure link that expires after two minutes.</li></ul></div>
   </article>
   <aside className="h-fit rounded-2xl border border-[#e7e2d8] bg-white p-6 shadow-[0_8px_28px_rgba(35,32,24,.035)]">
    <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8b857a]">Resource price</p>
    <p className="mt-2 text-3xl font-bold tracking-tight text-[#25241f]">{price}</p>
    <div className="mt-5 flex items-center gap-2 rounded-xl bg-[#f7f6f2] p-3 text-[10px] leading-5 text-[#6e6a60]"><LockKeyhole size={15} className="shrink-0 text-[#8b6a36]"/> Private delivery. Your download is available only to your account.</div>
    {isFree?(claimed?<div className="mt-5 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><div className="flex items-center gap-2 text-emerald-900"><CheckCircle2 size={17}/><p className="text-xs font-bold">Resource claimed</p></div><p className="text-[11px] leading-5 text-emerald-800">{message}</p><Link href="/student/digital-library" className="inline-flex items-center gap-2 rounded-lg bg-[#24251f] px-4 py-3 text-xs font-bold text-white hover:bg-[#42433a]">Open digital library <Download size={14}/></Link></div>:<button type="button" disabled={working} onClick={()=>void claimFree()} className="mt-5 min-h-11 w-full rounded-xl bg-[#292a24] px-4 py-3 text-xs font-bold text-white hover:bg-[#45463d] disabled:cursor-not-allowed disabled:opacity-60">{working?"Adding resource…":"Add free resource to library"}</button>)
    :<div className="mt-5"><p className="mb-3 text-[10px] font-bold uppercase tracking-wide text-[#8b857a]">Pay through central XDigi checkout</p><XdigitexServiceCheckout orderType="digital_product" itemId={product.id} amountKes={Number(product.price_kes)} label="digital resource" successHref="/student/digital-library"/></div>}
    {error&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-[11px] leading-5 text-red-800">{error}</p>}
   </aside>
  </section>
 </div>;
}

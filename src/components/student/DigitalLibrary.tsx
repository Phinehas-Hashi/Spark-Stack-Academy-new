"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Download, Library, ShieldCheck } from "lucide-react";

type Purchase = {
  id:string; product_id:string; amount_kes:number; currency:string; source:"mpesa"|"free";
  status:string; purchased_at:string;
  product:{id:string;title:string;description:string;category:string;file_name:string;file_size_bytes:number}|null;
};

export function DigitalLibrary(){
  const [purchases,setPurchases]=useState<Purchase[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [downloading,setDownloading]=useState("");
  const [notice,setNotice]=useState("");

  async function load(){
    setLoading(true);setError("");
    try{const response=await fetch("/api/student/digital-library",{cache:"no-store"});const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Your library could not be loaded.");setPurchases(payload.purchases??[]);}
    catch(cause){setError(cause instanceof Error?cause.message:"Your library could not be loaded.");}
    finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[]);

  async function download(purchase:Purchase){
    if(downloading)return;
    setDownloading(purchase.id);setError("");setNotice("");
    try{
      const response=await fetch("/api/student/digital-library/"+encodeURIComponent(purchase.id)+"/download",{cache:"no-store"});
      const payload=await response.json();if(!response.ok)throw new Error(payload.error||"The download link could not be created.");
      const opened=window.open(payload.url,"_blank","noopener,noreferrer");
      if(!opened)window.location.href=payload.url;
      setNotice("Your secure download link expires in two minutes.");
    }catch(cause){setError(cause instanceof Error?cause.message:"The download link could not be created.");}
    finally{setDownloading("");}
  }

  return <section className="space-y-4">
    <div className="flex items-center gap-2 rounded-xl border border-[#e7e2d8] bg-white p-4 text-[11px] leading-5 text-[#69665e]"><ShieldCheck size={17} className="shrink-0 text-[#8b6a36]"/> Only resources granted to your account appear here. Each download link is private and expires after two minutes.</div>
    {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error}</p>}
    {notice&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">{notice}</p>}
    {loading?<div className="rounded-2xl border border-[#e9e4da] bg-white p-12 text-center text-sm text-[#77736b]">Loading your library…</div>
    :!purchases.length?<div className="rounded-2xl border border-dashed border-[#d5cdbd] bg-white px-5 py-16 text-center"><Library className="mx-auto text-[#98763b]" size={30}/><h2 className="mt-4 text-sm font-bold text-[#25241f]">Your digital library is empty</h2><p className="mt-2 text-xs leading-5 text-[#858077]">Free resources and completed digital purchases will appear here.</p><Link href="/student/digital-products" className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-[#292a24] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#45463d]">Browse digital resources</Link></div>
    :<div className="grid gap-3 md:grid-cols-2">{purchases.map(purchase=><article key={purchase.id} className="rounded-2xl border border-[#e7e2d8] bg-white p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><span className="text-[9px] font-bold uppercase tracking-wide text-[#8b6a36]">{purchase.source==="free"?"Free resource":"Purchased resource"}</span><h2 className="mt-2 text-sm font-bold text-[#25241f]">{purchase.product?.title||"Digital learning resource"}</h2><p className="mt-1 truncate text-[10px] text-[#858077]">{purchase.product?.file_name||"Downloadable document"}</p></div><span className="rounded-full bg-[#eaf3eb] px-2.5 py-1 text-[9px] font-bold text-[#3a7046]">Access granted</span></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#eeeae2] pt-4"><span className="text-[10px] text-[#898377]">Added {new Date(purchase.purchased_at).toLocaleDateString("en-KE")}</span><button type="button" disabled={downloading===purchase.id} onClick={()=>void download(purchase)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#292a24] px-4 py-2.5 text-[10px] font-bold text-white hover:bg-[#45463d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b18d4c] disabled:opacity-60">{downloading===purchase.id?"Preparing…":"Download resource"} <Download size={13}/></button></div></article>)}</div>}
  </section>;
}

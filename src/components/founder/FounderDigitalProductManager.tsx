"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";

type Product = {
  id: string; title: string; slug: string; description: string; category: string;
  price_kes: number; currency: string; file_name: string; file_mime_type: string;
  file_size_bytes: number; status: "draft" | "published" | "archived";
  published_at: string | null; created_at: string; updated_at: string;
};
const categories = [
  ["workbook","Workbooks"],["study_guide","Study guides"],["template","Templates"],
  ["revision_material","Revision materials"],["educational_resource","Educational resources"],["other","Other"],
];
const field = "mt-2 w-full rounded-xl border border-[#e5e0d6] bg-white px-3.5 py-3 text-sm text-[#292a24] outline-none transition focus:border-[#b39255]";
const label = "block text-xs font-semibold text-[#4c4b43]";

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function formatPrice(amount: number) {
  return amount === 0 ? "Free" : `KSh ${amount.toLocaleString("en-KE")}`;
}

export default function FounderDigitalProductManager() {
  const [products,setProducts] = useState<Product[]>([]);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [actionId,setActionId] = useState("");
  const [notice,setNotice] = useState("");
  const [error,setError] = useState("");
  const [title,setTitle] = useState("");
  const [description,setDescription] = useState("");
  const [category,setCategory] = useState("workbook");
  const [price,setPrice] = useState("0");
  const [file,setFile] = useState<File|null>(null);

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/founder/digital-products",{cache:"no-store"});
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Products could not be loaded.");
      setProducts(payload.products ?? []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Products could not be loaded."); }
    finally { setLoading(false); }
  }
  useEffect(()=>{void load();},[]);

  const published = useMemo(()=>products.filter(p=>p.status==="published").length,[products]);
  const drafts = useMemo(()=>products.filter(p=>p.status==="draft").length,[products]);
  const archived = useMemo(()=>products.filter(p=>p.status==="archived").length,[products]);

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const body = new FormData();
      body.set("title",title); body.set("description",description); body.set("category",category);
      body.set("priceKes",price); body.set("file",file);
      const response = await fetch("/api/founder/digital-products",{method:"POST",body});
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Product could not be created.");
      setNotice(payload.message || "Product saved.");
      setTitle(""); setDescription(""); setCategory("workbook"); setPrice("0"); setFile(null);
      const input=document.getElementById("digital-product-file") as HTMLInputElement|null;
      if(input) input.value="";
      await load();
    } catch(cause) { setError(cause instanceof Error ? cause.message : "Product could not be created."); }
    finally { setSaving(false); }
  }

  async function changeStatus(product: Product, action: "publish"|"unpublish"|"archive") {
    setActionId(product.id); setError(""); setNotice("");
    try {
      const response=await fetch("/api/founder/digital-products",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:product.id,action})});
      const payload=await response.json();
      if(!response.ok) throw new Error(payload.error || "Product status could not be changed.");
      setNotice(payload.message || "Product updated.");
      await load();
    } catch(cause) { setError(cause instanceof Error ? cause.message : "Product status could not be changed."); }
    finally { setActionId(""); }
  }

  async function previewFile(product: Product) {
    setActionId(product.id); setError("");
    try {
      const response=await fetch(`/api/founder/digital-products?download=${encodeURIComponent(product.id)}`,{cache:"no-store"});
      const payload=await response.json();
      if(!response.ok) throw new Error(payload.error || "Secure file preview unavailable.");
      window.open(payload.url,"_blank","noopener,noreferrer");
    } catch(cause) { setError(cause instanceof Error ? cause.message : "Secure file preview unavailable."); }
    finally { setActionId(""); }
  }

  return <main className="space-y-6">
    <section className="relative overflow-hidden rounded-2xl bg-[#191a1b] px-6 py-7 text-white sm:px-8 sm:py-9">
      <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full border border-[#d9bc7b]/15"/>
      <div className="relative">
        <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#dfc17e]">Founder OS · Digital commerce</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Product management</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">Create and govern downloadable educational resources. Every product file stays private in storage; public access is never granted through a permanent file URL.</p></div>
          <div className="flex flex-wrap items-center gap-2"><Link href="/founder/digital-product-sales" className="inline-flex min-h-10 items-center rounded-lg border border-[#dfc17e]/50 bg-[#dfc17e]/15 px-4 py-2 text-[10px] font-bold text-[#f3dfb2] hover:bg-[#dfc17e]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#dfc17e]">View sales</Link><span className="rounded-full border border-white/15 bg-white/5 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-white/85">Digital only</span></div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[["Published products",published],["Draft products",drafts],["Archived products",archived]].map(([name,value])=><div key={String(name)} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3"><p className="text-[9px] font-bold uppercase tracking-[.16em] text-white/45">{name}</p><p className="mt-2 text-2xl font-semibold">{value}</p></div>)}
        </div>
      </div>
    </section>

    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-[#d7e6d9] bg-[#f1f7f1] p-3 text-sm text-[#315e3a]">{notice}</p>}

    <section className="grid gap-6 xl:grid-cols-[.88fr_1.12fr]">
      <form onSubmit={createProduct} className="h-fit space-y-5 rounded-2xl border border-[#e9e5dc] bg-white p-5 shadow-[0_12px_36px_rgba(35,32,24,.035)] sm:p-6">
        <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Catalogue creation</p><h2 className="mt-1 text-xl font-semibold text-[#292a24]">Add a digital product</h2><p className="mt-2 text-xs leading-5 text-[#77736b]">New products are saved as private drafts. Publish only after checking the file and product details.</p></div>
        <label className={label}>Product title<input className={field} required minLength={3} maxLength={140} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. KCSE Mathematics Revision Workbook"/></label>
        <label className={label}>Description<textarea className={field} required minLength={10} maxLength={5000} rows={4} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Explain what the learner receives and who the resource is for."/></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>Category<select className={field} value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>
          <label className={label}>Price (KSh)<input className={field} required type="number" min="0" step="1" value={price} onChange={e=>setPrice(e.target.value)}/><span className="mt-1 block text-[10px] text-[#8a8478]">Set 0 for a free resource.</span></label>
        </div>
        <label className={label}>Downloadable file
          <input id="digital-product-file" className="mt-2 block w-full text-xs text-[#6d685e] file:mr-3 file:rounded-lg file:border-0 file:bg-[#f2eee5] file:px-4 file:py-3 file:text-xs file:font-semibold file:text-[#6f572f]" type="file" required accept=".pdf,.epub,.docx,.pptx,.xlsx" onChange={e=>setFile(e.target.files?.[0] ?? null)}/>
          <span className="mt-2 block text-[10px] leading-5 text-[#898377]">PDF, EPUB, DOCX, PPTX or XLSX · maximum 25 MB. Executables and archives are not accepted.</span>
        </label>
        {file && <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f8f7f3] px-3 py-2.5 text-xs"><span className="min-w-0 truncate font-medium text-[#45443d]">{file.name}</span><span className="shrink-0 text-[#888176]">{formatBytes(file.size)}</span></div>}
        <button disabled={saving || !file} className="w-full rounded-xl bg-[#24251f] px-4 py-3.5 text-xs font-bold text-white transition hover:bg-[#393a32] disabled:cursor-not-allowed disabled:opacity-50">{saving?"Saving secure draft…":"Save product as draft"}</button>
        <p className="text-[10px] leading-5 text-[#8b8579]">Product files are uploaded to a private bucket. Only the Founder API can create short-lived preview links. Checkout and customer downloads are not enabled by this management screen.</p>
      </form>

      <section className="min-w-0 rounded-2xl border border-[#e9e5dc] bg-white p-5 shadow-[0_12px_36px_rgba(35,32,24,.035)] sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Digital catalogue</p><h2 className="mt-1 text-xl font-semibold text-[#292a24]">Product library</h2></div><button type="button" onClick={()=>void load()} className="rounded-lg border border-[#e5e0d6] px-3 py-2 text-[10px] font-semibold text-[#615b50]">Refresh</button></div>
        {loading ? <div className="grid min-h-48 place-items-center text-xs text-[#888176]">Loading product catalogue…</div> : products.length===0 ? <div className="mt-5 grid min-h-56 place-items-center rounded-xl border border-dashed border-[#ded8cc] bg-[#fcfbf8] px-5 text-center"><div><p className="text-sm font-semibold text-[#4b4941]">No digital products yet</p><p className="mt-2 max-w-sm text-xs leading-5 text-[#898377]">Create the first downloadable workbook, guide or learning resource using the form.</p></div></div> : <div className="mt-5 space-y-3">{products.map(product=><article key={product.id} className="rounded-xl border border-[#eee9df] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-[#302f29]">{product.title}</h3><span className={product.status==="published"?"rounded-full bg-[#eaf3eb] px-2.5 py-1 text-[9px] font-bold uppercase text-[#3a7046]":product.status==="archived"?"rounded-full bg-[#f0efed] px-2.5 py-1 text-[9px] font-bold uppercase text-[#716d65]":"rounded-full bg-[#f7f0e2] px-2.5 py-1 text-[9px] font-bold uppercase text-[#8a6b35]"}>{product.status}</span></div><p className="mt-1 text-[10px] text-[#8a8478]">{categories.find(c=>c[0]===product.category)?.[1] ?? product.category} · {formatPrice(product.price_kes)} · {formatBytes(product.file_size_bytes)}</p></div><button type="button" disabled={actionId===product.id} onClick={()=>void previewFile(product)} className="shrink-0 rounded-lg border border-[#e5e0d6] px-3 py-2 text-[10px] font-semibold text-[#5e594e] disabled:opacity-50">{actionId===product.id?"Working…":"Preview file"}</button></div>
          <p className="mt-3 line-clamp-2 text-xs leading-5 text-[#77736b]">{product.description}</p><p className="mt-2 truncate text-[10px] text-[#969083]">{product.file_name}</p>
          <div className="mt-4 flex flex-wrap gap-2">{product.status==="draft" && <button type="button" disabled={!!actionId} onClick={()=>void changeStatus(product,"publish")} className="rounded-lg bg-[#292a24] px-3 py-2 text-[10px] font-bold text-white disabled:opacity-50">Publish</button>}{product.status==="published" && <button type="button" disabled={!!actionId} onClick={()=>void changeStatus(product,"unpublish")} className="rounded-lg border border-[#ded6c7] px-3 py-2 text-[10px] font-semibold text-[#725a32] disabled:opacity-50">Return to draft</button>}{product.status!=="archived" && <button type="button" disabled={!!actionId} onClick={()=>void changeStatus(product,"archive")} className="rounded-lg border border-[#ead9d5] px-3 py-2 text-[10px] font-semibold text-[#98574d] disabled:opacity-50">Archive</button>}</div>
        </article>)}</div>}
      </section>
    </section>
  </main>;
}

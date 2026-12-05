"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, BookOpen, Search, ShoppingBag } from "lucide-react";

type Product = {
  id: string; title: string; slug: string; description: string; category: string;
  price_kes: number; currency: string; file_mime_type: string; file_size_bytes: number;
  published_at: string;
};

const categoryNames: Record<string,string> = {
  workbook: "Workbooks", study_guide: "Study guides", template: "Templates",
  revision_material: "Revision materials", educational_resource: "Educational resources",
  other: "Other resources",
};
const price = (amount:number) => amount === 0 ? "Free" : "KSh " + amount.toLocaleString("en-KE");

export function DigitalProductMarketplace() {
  const [products,setProducts] = useState<Product[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [search,setSearch] = useState("");
  const [category,setCategory] = useState("all");

  useEffect(() => {
    let active = true;
    fetch("/api/student/digital-products",{cache:"no-store"})
      .then(async response => {
        const payload = await response.json();
        if(!response.ok) throw new Error(payload.error || "The digital catalogue could not be loaded.");
        return payload.products as Product[];
      })
      .then(rows => { if(active) setProducts(rows ?? []); })
      .catch(cause => { if(active) setError(cause instanceof Error ? cause.message : "The digital catalogue could not be loaded."); })
      .finally(() => { if(active) setLoading(false); });
    return () => { active = false; };
  },[]);

  const categories = useMemo(() => [...new Set(products.map(p=>p.category))],[products]);
  const filtered = useMemo(() => products.filter(product => {
    const matchesCategory = category === "all" || product.category === category;
    const term = search.trim().toLowerCase();
    return matchesCategory && (!term || (product.title+" "+product.description).toLowerCase().includes(term));
  }),[products,category,search]);

  return <section className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
      <label className="flex items-center gap-2 rounded-xl border border-[#e5e0d6] bg-white px-4 py-3">
        <Search size={16} className="text-[#8c713f]"/>
        <input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search workbooks, guides and templates" className="w-full bg-transparent text-sm text-[#24231f] outline-none placeholder:text-[#969086]"/>
      </label>
      <select aria-label="Filter by category" value={category} onChange={event=>setCategory(event.target.value)} className="rounded-xl border border-[#e5e0d6] bg-white px-4 py-3 text-sm font-medium text-[#302f29] outline-none focus:border-[#ad8b4d]">
        <option value="all">All categories</option>
        {categories.map(item=><option key={item} value={item}>{categoryNames[item]||item}</option>)}
      </select>
    </div>
    {loading ? <div className="rounded-2xl border border-[#e9e4da] bg-white px-5 py-16 text-center text-sm text-[#77736b]">Loading digital resources…</div>
    : error ? <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error}</div>
    : !filtered.length ? <div className="rounded-2xl border border-dashed border-[#d5cdbd] bg-white px-5 py-16 text-center"><BookOpen className="mx-auto text-[#98763b]" size={28}/><h3 className="mt-4 text-sm font-bold text-[#25241f]">{products.length ? "No matching resources" : "The digital shelves are being prepared"}</h3><p className="mt-2 text-xs leading-5 text-[#858077]">{products.length ? "Try another search term or category." : "Published workbooks, guides and learning templates will appear here."}</p></div>
    : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {filtered.map(product=><article key={product.id} className="flex min-w-0 flex-col rounded-2xl border border-[#e7e2d8] bg-white p-5 shadow-[0_8px_28px_rgba(35,32,24,.035)] transition hover:-translate-y-0.5 hover:border-[#c9ad78] hover:shadow-[0_16px_35px_rgba(35,32,24,.07)]">
        <div className="flex items-start justify-between gap-3"><span className="rounded-full bg-[#f5f0e5] px-3 py-1.5 text-[9px] font-bold uppercase tracking-wide text-[#755a2e]">{categoryNames[product.category]||"Learning resource"}</span><span className="shrink-0 text-[10px] font-semibold text-[#858077]">{product.file_mime_type.split("/").pop()?.toUpperCase()}</span></div>
        <h2 className="mt-5 text-base font-bold leading-snug text-[#25241f]">{product.title}</h2>
        <p className="mt-2 line-clamp-4 min-h-[80px] text-xs leading-5 text-[#77736b]">{product.description}</p>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#eeeae2] pt-5">
          <strong className="text-sm text-[#292820]">{price(Number(product.price_kes))}</strong>
          <Link href={"/student/digital-products/"+encodeURIComponent(product.slug)} className="inline-flex items-center gap-2 rounded-lg bg-[#292a24] px-3.5 py-2.5 text-[10px] font-bold text-white transition hover:bg-[#45463d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b18d4c]">View resource <ArrowUpRight size={13}/></Link>
        </div>
      </article>)}
    </div>}
    <div className="flex items-center gap-2 text-[10px] leading-5 text-[#8a8478]"><ShoppingBag size={14}/> Secure purchases are added to your personal digital library after payment confirmation.</div>
  </section>;
}

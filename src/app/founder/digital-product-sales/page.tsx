import Link from "next/link";
import { requireAcademyRole } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const money = (amount:number) => "KSh " + amount.toLocaleString("en-KE",{minimumFractionDigits:2,maximumFractionDigits:2});

type Sale = {
  id:string; product_id:string; student_id:string; amount_kes:number; source:string;
  status:string; purchased_at:string;
  product:{title:string;category:string}|null;
  payment:{status:string;provider_receipt:string|null}|null;
};

export default async function FounderDigitalProductSalesPage() {
  await requireAcademyRole(["founder"],"/admin-login");
  const db=createSupabaseAdminClient();
  const {data,error}=await db.from("digital_product_purchases")
    .select("id,product_id,student_id,amount_kes,source,status,purchased_at,product:digital_products(title,category),payment:payment_transactions(status,provider_receipt)")
    .order("purchased_at",{ascending:false}).limit(5000);
  const rows=(data??[]) as unknown as Sale[];
  const valid=rows.filter(row=>row.status==="granted"&&(row.source==="free"||(row.source==="mpesa"&&row.payment?.status==="succeeded")));
  const paid=valid.filter(row=>row.source==="mpesa");
  const free=valid.filter(row=>row.source==="free");
  const gross=paid.reduce((sum,row)=>sum+Number(row.amount_kes||0),0);
  const distinctProducts=new Set(valid.map(row=>row.product_id)).size;
  return <main className="space-y-6">
    <header className="rounded-2xl bg-[#191a1b] px-6 py-7 text-white sm:px-8">
      <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#dfc17e]">Founder OS · Digital commerce</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-semibold tracking-tight">Digital product sales</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-white/70">Verified paid purchases, free claims and customer entitlements for the Academy’s downloadable learning resources.</p></div>
        <Link href="/founder/marketplace-products" className="inline-flex min-h-10 items-center rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20">Back to product management</Link>
      </div>
    </header>
    {error?<section role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900"><strong>Sales data is not available yet.</strong><p className="mt-1 text-xs">Apply the digital product catalogue and purchase-entitlement migrations before using this report. No sales have been inferred or backfilled.</p></section>:<>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[{label:"Verified paid purchases",value:paid.length.toLocaleString("en-KE"),note:"Payment status confirmed by M-Pesa callback"},{label:"Gross paid volume",value:money(gross),note:"Original KSh purchase amounts"},{label:"Free resource claims",value:free.length.toLocaleString("en-KE"),note:"Free products added to student libraries"},{label:"Products with entitlements",value:distinctProducts.toLocaleString("en-KE"),note:"Unique products with at least one granted entitlement"}].map(item=><article key={item.label} className="rounded-xl border border-[#e8e3d9] bg-white p-5"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b857a]">{item.label}</p><p className="mt-3 text-xl font-bold text-[#25241f]">{item.value}</p><p className="mt-2 text-[10px] leading-5 text-[#898377]">{item.note}</p></article>)}
      </section>
      <section className="overflow-hidden rounded-xl border border-[#e8e3d9] bg-white">
        <div className="border-b border-[#eeeae2] px-5 py-4"><h2 className="text-sm font-bold text-[#292820]">Recent product entitlements</h2><p className="mt-1 text-[10px] text-[#898377]">Only granted purchases and claims are included.</p></div>
        {!valid.length?<p className="p-8 text-center text-xs text-[#898377]">No digital product purchases or free claims recorded yet.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead className="bg-[#faf9f6] text-[10px] uppercase tracking-wider text-[#8b857a]"><tr><th className="px-5 py-3">Product</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Payment reference</th><th className="px-5 py-3 text-right">Amount</th></tr></thead><tbody className="divide-y divide-[#f0ede7]">{valid.slice(0,100).map(row=><tr key={row.id}><td className="px-5 py-3"><p className="font-semibold text-[#292820]">{row.product?.title||"Digital resource"}</p><p className="mt-1 text-[9px] text-[#9b9488]">{row.product?.category||"Learning resource"}</p></td><td className="px-4 py-3 capitalize">{row.source==="mpesa"?"Paid · M-Pesa":"Free claim"}</td><td className="px-4 py-3 text-[#77736b]">{new Date(row.purchased_at).toLocaleString("en-KE")}</td><td className="px-4 py-3 font-mono text-[10px] text-[#77736b]">{row.payment?.provider_receipt||"—"}</td><td className="px-5 py-3 text-right font-semibold tabular-nums">{money(Number(row.amount_kes))}</td></tr>)}</tbody></table></div>}
      </section>
    </>}
  </main>;
}

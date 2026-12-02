import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { PremiumPricingManager } from "@/components/founder/PremiumPricingManager";

export const dynamic = "force-dynamic";
const labels: Record<string,string> = {premium_monthly:"Monthly membership",premium_annual:"Annual membership"};

export default async function PremiumManagementPage() {
  const db = createSupabaseAdminClient();
  const [{data:plans},{data:history}] = await Promise.all([
    db.from("platform_pricing").select("pricing_key,amount_kes,currency").in("pricing_key",["premium_monthly","premium_annual"]),
    db.from("platform_pricing_history").select("id,pricing_key,previous_amount_kes,new_amount_kes,reason,effective_at").in("pricing_key",["premium_monthly","premium_annual"]).order("effective_at",{ascending:false}).limit(12),
  ]);
  return <main className="space-y-6">
    <div><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Founder · Commercial controls</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Premium pricing</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#77736b]">Set the official monthly and annual membership prices. Student checkout reads these values directly; prices are never hardcoded in the student portal.</p></div>
    <PremiumPricingManager plans={plans??[]}/>
    <section className="rounded-2xl border border-[#e7e1d5] bg-white p-5">
      <h2 className="text-sm font-bold text-[#292820]">Pricing change history</h2>
      {history?.length?<div className="mt-4 divide-y divide-[#f0ede7]">{history.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"><div><p className="font-semibold">{labels[item.pricing_key]||item.pricing_key}</p><p className="mt-1 text-[10px] text-[#8b857a]">{item.reason||"No reason supplied"} · {new Date(item.effective_at).toLocaleString("en-KE")}</p></div><p className="font-bold">{item.previous_amount_kes===null?"Not set":"KSh "+Number(item.previous_amount_kes).toLocaleString("en-KE")} → KSh {Number(item.new_amount_kes).toLocaleString("en-KE")}</p></div>)}</div>:<p className="mt-3 text-xs text-[#8b857a]">No pricing changes recorded.</p>}
    </section>
  </main>;
}

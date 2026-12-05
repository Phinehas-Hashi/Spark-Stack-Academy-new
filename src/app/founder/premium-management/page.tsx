import {createSupabaseAdminClient} from "@/lib/supabase/server";
import {requireAcademyRole} from "@/lib/auth/require-user";
import {CommercialPricingCatalogue} from "@/components/founder/CommercialPricingCatalogue";
export const dynamic="force-dynamic";
export default async function PremiumManagementPage(){
 await requireAcademyRole(["founder"],"/admin-login");
 const db=createSupabaseAdminClient();
 const [{data:prices,error},{data:history}]=await Promise.all([
  db.from("commercial_price_catalogue").select("price_key,revenue_stream_key,label,description,amount_kes,currency,billing_unit,status,approved_at").order("revenue_stream_key").order("label"),
  db.from("commercial_price_history").select("id,price_key,previous_amount_kes,new_amount_kes,reason,action,created_at").order("created_at",{ascending:false}).limit(40)
 ]);
 return <main className="space-y-6">
  <header><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Founder · Commercial governance</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Commercial price catalogue</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#77736b]">Central pricing authority for learner memberships, assessments, examinations and certificates. Every price change is attributed to the Founder and retained in the audit history.</p></header>
  {error?<div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">The commercial price catalogue could not be loaded. Verify the latest database migration.</div>:<CommercialPricingCatalogue initialPrices={prices??[]} history={history??[]}/>}
 </main>;
}

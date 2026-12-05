import Link from "next/link";
import { requireAcademyRole } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { CommercialControls } from "@/components/founder/CommercialControls";
import { CommercialPricingCatalogue } from "@/components/founder/CommercialPricingCatalogue";

export const dynamic = "force-dynamic";

export default async function FounderMarketplacePage() {
  await requireAcademyRole(["founder"], "/admin-login");
  const db = createSupabaseAdminClient();

  const [
    { data: streams, error: streamError },
    { data: events, error: eventError },
    { data: feeSetting, error: feeError },
    { data: prices, error: priceError },
    { data: history, error: historyError },
  ] = await Promise.all([
    db.from("commercial_revenue_streams").select("*").order("phase").order("name"),
    db.from("commercial_approval_events").select("id,stream_key,event_type,previous_status,new_status,note,created_at").order("created_at", { ascending: false }).limit(40),
    db.from("commercial_settings").select("value").eq("setting_key", "institution_transaction_fee").maybeSingle(),
    db.from("commercial_price_catalogue").select("price_key,revenue_stream_key,label,description,amount_kes,currency,billing_unit,status,approved_at").order("revenue_stream_key").order("label"),
    db.from("commercial_price_history").select("id,price_key,previous_amount_kes,new_amount_kes,reason,action,created_at").order("created_at", { ascending: false }).limit(40),
  ]);

  const controlsUnavailable = streamError || eventError || feeError;
  const pricingUnavailable = priceError || historyError;
  const streamRows = streams ?? [];
  const priceRows = prices ?? [];
  const fee = feeSetting?.value ?? { enabled: false, rate_percent: 0, proposed_rate_percent: 2, requires_founder_approval: true };
  const activeStreams = streamRows.filter(stream => stream.enabled).length;
  const awaitingApproval = streamRows.filter(stream => stream.status === "proposed").length;
  const approvedPrices = priceRows.filter(price => price.status === "approved").length;

  return (
    <main className="space-y-7">
      <header className="relative overflow-hidden rounded-2xl bg-[#191a1b] px-6 py-7 text-white sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-14 -top-20 h-64 w-64 rounded-full border border-[#d9bc7b]/15" />
        <div className="relative">
          <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#dfc17e]">Founder · Marketplace governance</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Marketplace & pricing</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-white/60">One control room for commercial stream approvals and the Founder-controlled price catalogue. Approving a price does not activate a revenue stream or enable checkout.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[{ label: "Active revenue streams", value: activeStreams }, { label: "Awaiting approval", value: awaitingApproval }, { label: "Approved catalogue prices", value: approvedPrices }].map(item => (
              <div key={item.label} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                <p className="text-[9px] font-bold uppercase tracking-[.16em] text-white/45">{item.label}</p>
                <p className="mt-2 text-2xl font-semibold">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </header>

      <section className="grid gap-3 md:grid-cols-2">
        <Link href="/founder/marketplace-products" className="group rounded-xl border border-[#e9e5dc] bg-white p-5 transition hover:border-[#c9a45c] hover:shadow-sm">
          <p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Catalogue operations</p>
          <h2 className="mt-2 text-base font-semibold text-[#292820]">Product management <span className="float-right text-[#b18c4e] transition group-hover:translate-x-1">→</span></h2>
          <p className="mt-2 text-xs leading-5 text-[#77736b]">Manage approved digital learning resources and creator products. This destination is being built as a separate product workflow.</p>
        </Link>
        <Link href="/founder/platform-settings" className="group rounded-xl border border-[#e9e5dc] bg-white p-5 transition hover:border-[#c9a45c] hover:shadow-sm">
          <p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Platform configuration</p>
          <h2 className="mt-2 text-base font-semibold text-[#292820]">Marketplace commission & payment safety <span className="float-right text-[#b18c4e] transition group-hover:translate-x-1">→</span></h2>
          <p className="mt-2 text-xs leading-5 text-[#77736b]">Review the instructor revenue split and payment provider readiness in the existing platform controls.</p>
        </Link>
      </section>

      <section className="rounded-xl border border-[#eadfc8] bg-[#fffaf0] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#98743b]">Institution fee safeguard</p><h2 className="mt-1 text-base font-semibold text-[#292820]">No institution transaction fee is currently approved</h2></div>
          <span className="rounded-full border border-amber-200 bg-white px-3 py-1 text-[10px] font-bold text-amber-800">0% applied</span>
        </div>
        <p className="mt-2 text-xs leading-5 text-[#6f685a]">Current applied rate: {Number((fee as { rate_percent?: number }).rate_percent ?? 0)}%. The proposed 2% reference remains disabled and is not charged. Institution-owned course proceeds remain separate from Academy revenue.</p>
      </section>

      {controlsUnavailable ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Commercial stream controls could not be loaded. Verify the commercial revenue migration and database permissions before making commercial decisions.</section>
      ) : (
        <section className="space-y-4">
          <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">01 · Commercial stream governance</p><h2 className="mt-1 text-xl font-semibold text-[#292820]">Approve and activate business models</h2><p className="mt-1 text-xs text-[#77736b]">Every stream starts proposed and disabled. Activation is a separate, audited Founder decision.</p></div>
          <CommercialControls initialStreams={streamRows} initialEvents={events ?? []} institutionFee={fee as { enabled?: boolean; rate_percent?: number; proposed_rate_percent?: number; requires_founder_approval?: boolean }} />
        </section>
      )}

      <section className="space-y-4">
        <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">02 · Founder price authority</p><h2 className="mt-1 text-xl font-semibold text-[#292820]">Commercial price catalogue</h2><p className="mt-1 text-xs text-[#77736b]">Set and approve learner membership, assessment, examination and certificate prices. Changes are recorded in the price history.</p></div>
        {pricingUnavailable ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">The price catalogue could not be loaded. Verify the commercial pricing migration before editing prices.</div>
        ) : (
          <CommercialPricingCatalogue initialPrices={priceRows} history={history ?? []} />
        )}
      </section>
    </main>
  );
}

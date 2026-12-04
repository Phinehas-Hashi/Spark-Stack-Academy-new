import { requireAcademyRole } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { CommercialControls } from "@/components/founder/CommercialControls";

export const dynamic = "force-dynamic";

export default async function CommercialControlsPage() {
  await requireAcademyRole(["founder"], "/admin-login");
  const db = createSupabaseAdminClient();
  const [{ data: streams, error: streamError }, { data: events, error: eventError }, { data: feeSetting, error: feeError }] = await Promise.all([
    db.from("commercial_revenue_streams").select("*").order("phase").order("name"),
    db.from("commercial_approval_events").select("id,stream_key,event_type,previous_status,new_status,note,created_at").order("created_at", { ascending: false }).limit(40),
    db.from("commercial_settings").select("value").eq("setting_key", "institution_transaction_fee").maybeSingle(),
  ]);
  if (streamError || eventError || feeError) throw new Error("Commercial controls are not available. Verify the commercial revenue migration.");
  return <main className="space-y-6">
    <header className="rounded-2xl bg-[#191a1b] px-6 py-7 text-white sm:px-8">
      <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#dfc17e]">Founder · Commercial governance</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Commercial control centre</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">Govern the Academy&apos;s twelve revenue streams, record approvals and control activation. Prices, fees and revenue-sharing policies remain separately subject to Founder approval.</p>
    </header>
    <CommercialControls initialStreams={streams??[]} initialEvents={events??[]} institutionFee={feeSetting?.value??{enabled:false,rate_percent:0,proposed_rate_percent:2,requires_founder_approval:true}}/>
  </main>;
}

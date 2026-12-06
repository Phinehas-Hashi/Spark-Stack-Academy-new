import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";

export const runtime = "nodejs";

export async function GET() {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  try { await requireAcademyUser(["founder"]); }
  catch { return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 }); }
  const db = createSupabaseAdminClient();
  const { data: subscriptions, error } = await db.from("verification_plus_subscriptions")
    .select("id,subject_type,subject_profile_id,subject_institution_id,plan_key,status,amount_kes,currency,benefits_snapshot,payment_transaction_id,current_period_start,current_period_end,cancelled_at,created_at")
    .order("created_at", { ascending: false }).limit(250);
  if (error) return NextResponse.json({ error: "Verified Plus subscriptions could not be loaded." }, { status: 500 });
  const profileIds = [...new Set((subscriptions ?? []).flatMap(s => s.subject_profile_id ? [s.subject_profile_id] : []))];
  const institutionIds = [...new Set((subscriptions ?? []).flatMap(s => s.subject_institution_id ? [s.subject_institution_id] : []))];
  const paymentIds = [...new Set((subscriptions ?? []).flatMap(s => s.payment_transaction_id ? [s.payment_transaction_id] : []))];
  const [profiles, institutions, payments] = await Promise.all([
    profileIds.length ? db.from("profiles").select("id,full_name,email,role").in("id", profileIds) : Promise.resolve({ data: [], error: null }),
    institutionIds.length ? db.from("institutions").select("id,name,legal_name").in("id", institutionIds) : Promise.resolve({ data: [], error: null }),
    paymentIds.length ? db.from("payment_transactions").select("id,status,provider_receipt,paid_at,provider_checkout_id").in("id", paymentIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (profiles.error || institutions.error || payments.error) return NextResponse.json({ error: "Verified Plus subscription details could not be loaded." }, { status: 500 });
  return NextResponse.json({
    subscriptions: (subscriptions ?? []).map(subscription => ({
      ...subscription,
      profile: profiles.data?.find(p => p.id === subscription.subject_profile_id) ?? null,
      institution: institutions.data?.find(i => i.id === subscription.subject_institution_id) ?? null,
      payment: payments.data?.find(p => p.id === subscription.payment_transaction_id) ?? null,
      status: subscription.status === "active" && subscription.current_period_end && Date.parse(subscription.current_period_end) <= Date.now()
        ? "expired" : subscription.status,
    })),
  });
}

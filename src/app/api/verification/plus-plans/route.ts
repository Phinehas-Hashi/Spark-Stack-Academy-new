import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  let profile;
  try { ({ profile } = await requireAcademyUser(["student", "instructor", "institution_owner"])); }
  catch { return NextResponse.json({ error: "Sign in with an eligible account to view Verified Plus." }, { status: 401 }); }
  const db = createSupabaseAdminClient();
  let subjectType = "profile";
  let subjectProfileId: string | null = profile.id;
  let subjectInstitutionId: string | null = null;
  if (profile.role === "institution_owner") {
    const institutionId = new URL(request.url).searchParams.get("institutionId") ?? "";
    if (!UUID.test(institutionId)) return NextResponse.json({ error: "Select an institution workspace." }, { status: 400 });
    const { data: institution, error } = await db.from("institutions").select("id,created_by").eq("id", institutionId).maybeSingle();
    if (error || !institution) return NextResponse.json({ error: "The institution could not be found." }, { status: 404 });
    let owner = institution.created_by === profile.id;
    if (!owner) {
      const { data: membership, error: memberError } = await db.from("institution_members").select("member_role,status")
        .eq("institution_id", institutionId).eq("profile_id", profile.id).maybeSingle();
      if (memberError) return NextResponse.json({ error: "Institution ownership could not be confirmed." }, { status: 503 });
      owner = membership?.member_role === "owner" && membership?.status === "active";
    }
    if (!owner) return NextResponse.json({ error: "Only an active institution owner can manage institution Verified Plus." }, { status: 403 });
    subjectType = "institution"; subjectProfileId = null; subjectInstitutionId = institutionId;
  }
  const filter = subjectType === "profile" ? { subject_profile_id: subjectProfileId } : { subject_institution_id: subjectInstitutionId };
  const { data: basic, error: basicError } = await db.from("verification_records")
    .select("status,expires_at,internally_assigned").match(filter).maybeSingle();
  if (basicError) return NextResponse.json({ error: "Basic verification status could not be checked." }, { status: 503 });
  const eligible = !!basic && basic.status === "verified" && !basic.internally_assigned && !!basic.expires_at && Date.parse(basic.expires_at) > Date.now();
  const { data: subscription, error: subscriptionError } = await db.from("verification_plus_subscriptions")
    .select("plan_key,status,current_period_start,current_period_end,amount_kes,benefits_snapshot")
    .match(filter).in("status", ["pending", "active"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (subscriptionError) return NextResponse.json({ error: "Verified Plus subscription status could not be loaded." }, { status: 503 });
  const [{ data: plans, error: plansError }, { data: stream, error: streamError }] = await Promise.all([
    db.from("verification_plus_plans").select("plan_key,display_name,amount_kes,currency,billing_interval,benefits")
      .eq("enabled", true).order("amount_kes", { ascending: true }),
    db.from("commercial_revenue_streams").select("status,enabled").eq("stream_key", "spark_verified_plus").maybeSingle(),
  ]);
  if (plansError || streamError) return NextResponse.json({ error: "Verified Plus availability could not be loaded." }, { status: 503 });
  const checkoutAvailable = stream?.status === "active" && stream.enabled === true;
  const currentSubscription = subscription?.status === "active" && subscription.current_period_end
    && Date.parse(subscription.current_period_end) <= Date.now()
    ? { ...subscription, status: "expired" } : subscription;
  return NextResponse.json({ eligible, plans: eligible && checkoutAvailable ? plans ?? [] : [], subscription: currentSubscription ?? null, subjectType, institutionId: subjectInstitutionId });
}

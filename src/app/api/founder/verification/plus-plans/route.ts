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
  const { data, error } = await db.from("verification_plus_plans")
    .select("plan_key,display_name,amount_kes,currency,billing_interval,enabled,benefits,updated_at")
    .order("billing_interval", { ascending: true });
  if (error) return NextResponse.json({ error: "Verified Plus plans could not be loaded." }, { status: 500 });
  return NextResponse.json({ plans: data ?? [] });
}

export async function PATCH(request: Request) {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  let actor;
  try { actor = await requireAcademyUser(["founder"]); }
  catch { return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 }); }
  let body: { planKey?: string; amountKes?: number; enabled?: boolean; benefits?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid plan configuration." }, { status: 400 }); }
  const planKey = String(body.planKey ?? "");
  const amountKes = Number(body.amountKes);
  const enabled = body.enabled === true;
  const benefits = body.benefits;
  if (!["monthly", "annual"].includes(planKey) || !Number.isSafeInteger(amountKes) || amountKes < 0
    || (enabled && amountKes < 1) || !Array.isArray(benefits) || benefits.length > 12
    || benefits.some(item => typeof item !== "string" || item.trim().length < 3 || item.trim().length > 120)) {
    return NextResponse.json({ error: "Set a valid KSh price, activation state and up to 12 benefit descriptions." }, { status: 400 });
  }
  const db = createSupabaseAdminClient();
  if (enabled) {
    const { data: stream, error: streamError } = await db.from("commercial_revenue_streams")
      .select("status,enabled").eq("stream_key", "spark_verified_plus").maybeSingle();
    if (streamError) return NextResponse.json({ error: "Verified Plus revenue stream could not be checked." }, { status: 503 });
    if (!stream || stream.status !== "active" || stream.enabled !== true) {
      return NextResponse.json({ error: "Activate the Spark Verified Plus revenue stream in Founder Commercial Controls before enabling checkout." }, { status: 409 });
    }
  }
  const { data, error } = await db.rpc("configure_spark_verified_plus_plan", {
    p_actor_profile_id: actor.profile.id,
    p_plan_key: planKey,
    p_amount_kes: amountKes,
    p_enabled: enabled,
    p_benefits: benefits.map(item => String(item).trim()),
  });
  if (error) return NextResponse.json({ error: "The Verified Plus plan could not be saved." }, { status: 500 });
  if (data?.status === "forbidden") return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 });
  if (data?.status !== "success") return NextResponse.json({ error: "The Verified Plus plan configuration was rejected." }, { status: 400 });
  return NextResponse.json({ ok: true, planKey });
}

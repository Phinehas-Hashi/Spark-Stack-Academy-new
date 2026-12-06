import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { initiateMpesaStk, normalizeKenyanPhone } from "@/lib/payments/mpesa";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  let profile;
  try { ({ profile } = await requireAcademyUser(["instructor", "student", "institution_owner"])); }
  catch { return NextResponse.json({ error: "Sign in with an eligible account to purchase Verified Plus." }, { status: 401 }); }
  const blocked = await getMaintenanceBlock(profile, "payments", "critical_write");
  if (blocked) return NextResponse.json({ error: blocked.message, maintenance: blocked }, { status: 503, headers: { "Retry-After": "60" } });

  let body: { planKey?: string; phone?: string; idempotencyKey?: string; institutionId?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 }); }
  const planKey = String(body.planKey ?? "");
  const idempotencyKey = String(body.idempotencyKey ?? "");
  if (!["monthly", "annual"].includes(planKey) || !UUID.test(idempotencyKey)) {
    return NextResponse.json({ error: "Select a valid Verified Plus plan and checkout reference." }, { status: 400 });
  }
  let phone: string;
  try { phone = normalizeKenyanPhone(String(body.phone ?? "")); }
  catch { return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number." }, { status: 400 }); }

  const db = createSupabaseAdminClient();
  const subjectType = profile.role === "institution_owner" ? "institution" : "profile";
  let institutionId: string | null = null;
  if (subjectType === "institution") {
    institutionId = String(body.institutionId ?? "");
    if (!UUID.test(institutionId)) return NextResponse.json({ error: "Select a valid institution workspace." }, { status: 400 });
    const { data: institution, error: institutionError } = await db.from("institutions").select("id,created_by").eq("id", institutionId).maybeSingle();
    if (institutionError || !institution) return NextResponse.json({ error: "The institution could not be found." }, { status: 404 });
    let isOwner = institution.created_by === profile.id;
    if (!isOwner) {
      const { data: member, error } = await db.from("institution_members").select("member_role,status")
        .eq("institution_id", institutionId).eq("profile_id", profile.id).maybeSingle();
      if (error) return NextResponse.json({ error: "Institution ownership could not be confirmed." }, { status: 503 });
      isOwner = member?.member_role === "owner" && member?.status === "active";
    }
    if (!isOwner) return NextResponse.json({ error: "Only an active institution owner can purchase institution Verified Plus." }, { status: 403 });
  }

  const subjectFilter = subjectType === "profile" ? { subject_profile_id: profile.id } : { subject_institution_id: institutionId };
  const { data: basic, error: basicError } = await db.from("verification_records")
    .select("status,expires_at,internally_assigned").match(subjectFilter).maybeSingle();
  if (basicError) return NextResponse.json({ error: "Basic verification status could not be checked." }, { status: 503 });
  if (!basic || basic.status !== "verified" || basic.internally_assigned || !basic.expires_at || Date.parse(basic.expires_at) <= Date.now()) {
    return NextResponse.json({ error: "Verified Plus requires active Basic Verified approval. Complete the free verification review first." }, { status: 409 });
  }

  const { data: revenueStream, error: streamError } = await db.from("commercial_revenue_streams")
    .select("status,enabled").eq("stream_key", "spark_verified_plus").maybeSingle();
  if (streamError) return NextResponse.json({ error: "Verified Plus commercial availability could not be checked." }, { status: 503 });
  if (!revenueStream || revenueStream.status !== "active" || revenueStream.enabled !== true) {
    return NextResponse.json({ error: "Verified Plus checkout has not been activated by the Founder." }, { status: 503 });
  }

  const { data: plan, error: planError } = await db.from("verification_plus_plans")
    .select("plan_key,amount_kes,currency,billing_interval,enabled,benefits").eq("plan_key", planKey).maybeSingle();
  if (planError || !plan || !plan.enabled || plan.currency !== "KES" || !Number.isSafeInteger(Number(plan.amount_kes)) || Number(plan.amount_kes) < 1) {
    return NextResponse.json({ error: "This Verified Plus plan is not currently available." }, { status: 503 });
  }
  const { data: settings, error: settingsError } = await db.from("commercial_settings")
    .select("value").eq("setting_key", "payment_providers").maybeSingle();
  if (settingsError) return NextResponse.json({ error: "Payment configuration could not be checked." }, { status: 503 });
  const provider = (settings?.value as { mpesa?: { enabled?: boolean; environment?: string; production_enabled?: boolean } } | null)?.mpesa;
  const environment = process.env.MPESA_ENVIRONMENT || "sandbox";
  if (!provider?.enabled || provider.environment !== environment || (environment === "production" && provider.production_enabled !== true)) {
    return NextResponse.json({ error: "M-Pesa checkout is not enabled for this environment." }, { status: 503 });
  }

  const { data: prior, error: priorError } = await db.from("payment_transactions")
    .select("id,status,provider_checkout_id").eq("idempotency_key", idempotencyKey).eq("payer_id", profile.id).maybeSingle();
  if (priorError) return NextResponse.json({ error: "Could not verify this checkout attempt." }, { status: 503 });
  if (prior) {
    if (prior.provider_checkout_id) return NextResponse.json({ status: prior.status, checkoutRequestId: prior.provider_checkout_id, reused: true });
    return NextResponse.json({ error: "This checkout attempt has already been used. Start a new attempt." }, { status: 409 });
  }

  const amountKes = Number(plan.amount_kes);
  const { data: payment, error: paymentError } = await db.from("payment_transactions").insert({
    payer_id: profile.id, provider: "mpesa", amount_kes: amountKes, amount_original: amountKes,
    currency: "KES", exchange_rate_kes: 1, order_type: "verification_plus",
    revenue_stream_key: "spark_verified_plus", institution_id: institutionId, idempotency_key: idempotencyKey, status: "initiated",
    metadata: { phone_number: phone, plan_key: planKey, subject_type: subjectType,
      subject_profile_id: subjectType === "profile" ? profile.id : null,
      subject_institution_id: institutionId, plan_amount_kes: amountKes, billing_interval: plan.billing_interval },
  }).select("id").single();
  if (paymentError || !payment) return NextResponse.json({ error: "Could not create the payment attempt." }, { status: 409 });

  const { error: subscriptionError } = await db.from("verification_plus_subscriptions").insert({
    subject_type: subjectType, subject_profile_id: subjectType === "profile" ? profile.id : null,
    subject_institution_id: institutionId, plan_key: planKey, status: "pending",
    amount_kes: amountKes, currency: "KES", benefits_snapshot: plan.benefits ?? [], payment_transaction_id: payment.id,
  });
  if (subscriptionError) {
    await db.from("payment_transactions").update({ status: "failed", failure_code: "VERIFIED_PLUS_SUBSCRIPTION_CREATE_FAILED" }).eq("id", payment.id);
    return NextResponse.json({ error: subscriptionError.code === "23505" ? "A Verified Plus checkout is already pending for this identity." : "The subscription could not be created." }, { status: 409 });
  }

  try {
    const response = await initiateMpesaStk({ phone, amountKes, accountReference: "SSAVP" + payment.id.slice(0, 6), transactionDesc: "SparkVerify" });
    const { error: updateError } = await db.from("payment_transactions").update({
      status: "pending", provider_checkout_id: response.CheckoutRequestID,
      provider_payment_id: response.MerchantRequestID || null, provider_payload: response,
      updated_at: new Date().toISOString(),
    }).eq("id", payment.id);
    if (updateError) throw new Error("PAYMENT_REFERENCE_SAVE_FAILED");
      await db.rpc("replay_mpesa_callback_inbox", { p_checkout_request_id: response.CheckoutRequestID });
    return NextResponse.json({
      status: "pending", checkoutRequestId: response.CheckoutRequestID,
      message: response.CustomerMessage || "Check your phone and enter your M-Pesa PIN to approve Verified Plus.",
    });
  } catch (error) {
    if (error instanceof Error && (error.message === "PAYMENT_REFERENCE_SAVE_FAILED" || error.message === "MPESA_SUBMISSION_UNKNOWN")) {
        await db.from("payment_transactions").update({ failure_code: error.message, updated_at: new Date().toISOString() }).eq("id", payment.id);
        return NextResponse.json({ error: "Safaricom's response could not be confirmed or saved. This attempt is held for reconciliation; do not start another payment." }, { status: 503 });
      }
    await Promise.all([
      db.from("payment_transactions").update({ status: "failed", failure_code: "MPESA_REQUEST_FAILED", updated_at: new Date().toISOString() }).eq("id", payment.id),
      db.from("verification_plus_subscriptions").update({ status: "failed", updated_at: new Date().toISOString() }).eq("payment_transaction_id", payment.id),
    ]);
    return NextResponse.json({ error: "M-Pesa could not start the Verified Plus payment prompt." }, { status: 502 });
  }
}

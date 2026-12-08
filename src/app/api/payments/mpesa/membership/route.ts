import { NextResponse } from "next/server";
import { XDIGITEX_CENTRAL_PAYLINK_ONLY } from "@/lib/payments/xdigitex-paylink";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { persistMpesaStkAcceptance } from "@/lib/payments/submit-stk-checkout";
import { initiateMpesaStk, normalizeKenyanPhone } from "@/lib/payments/mpesa";

export const runtime = "nodejs";

type PlanKey = "premium_monthly" | "premium_annual";

export async function POST(request: Request) {
  if (XDIGITEX_CENTRAL_PAYLINK_ONLY) {
    return NextResponse.json({ error: "Academy payments now use the central XDigi Pay Link. Return to the purchase page to continue checkout." }, { status: 410 });
  }

  try {
    const { profile } = await requireAcademyUser(["student"]);
    const blocked = await getMaintenanceBlock(profile, "payments", "critical_write");
    if (blocked) return NextResponse.json({ error: blocked.message, maintenance: blocked }, { status: 503, headers: { "Retry-After": "60" } });
    const body = await request.json() as { planKey?: PlanKey; phone?: string; idempotencyKey?: string };
    const planKey = body.planKey;
    const idempotencyKey = String(body.idempotencyKey || "");
    if (planKey !== "premium_monthly" && planKey !== "premium_annual") {
      return NextResponse.json({ error: "Select a valid Premium plan." }, { status: 400 });
    }
    if (!/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
      return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
    }

    let phone: string;
    try { phone = normalizeKenyanPhone(String(body.phone || "")); }
    catch { return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number, e.g. 0712345678." }, { status: 400 }); }

    const db = createSupabaseAdminClient();
    const { data: revenueStream, error: streamError } = await db.from("commercial_revenue_streams")
      .select("status,enabled").eq("stream_key","premium_learner_memberships").maybeSingle();
    if (streamError) return NextResponse.json({ error: "Commercial availability could not be checked." }, { status: 503 });
    if (!revenueStream || revenueStream.status !== "active" || revenueStream.enabled !== true) {
      return NextResponse.json({ error: "Premium learner memberships are not yet commercially activated by the Founder." }, { status: 503 });
    }
    const { data: providerSettings, error: settingsError } = await db.from("commercial_settings")
      .select("value").eq("setting_key", "payment_providers").maybeSingle();
    if (settingsError) return NextResponse.json({ error: "Payment configuration could not be checked." }, { status: 503 });
    const providerConfig = (providerSettings?.value as { mpesa?: { enabled?: boolean; environment?: string; production_enabled?: boolean } } | null)?.mpesa;
    const environment = process.env.MPESA_ENVIRONMENT || "sandbox";
    if (!providerConfig?.enabled || providerConfig.environment !== environment ||
        (environment === "production" && providerConfig.production_enabled !== true)) {
      return NextResponse.json({ error: "M-Pesa checkout is not enabled for this environment." }, { status: 503 });
    }

    const { data: plan, error: planError } = await db.from("platform_pricing")
      .select("pricing_key,amount_kes,currency").eq("pricing_key", planKey).maybeSingle();
    if (planError || !plan) return NextResponse.json({ error: "This Premium plan is not currently available." }, { status: 404 });
    const amountKes = Number(plan.amount_kes);
    if (plan.currency !== "KES" || !Number.isSafeInteger(amountKes) || amountKes < 1) {
      return NextResponse.json({ error: "This Premium plan does not have a valid KSh checkout price." }, { status: 409 });
    }

    const { data: prior, error: priorError } = await db.from("payment_transactions")
      .select("id,status,provider_checkout_id").eq("idempotency_key", idempotencyKey)
      .eq("payer_id", profile.id).maybeSingle();

    if (priorError) {
      return NextResponse.json(
        { error: "Could not verify this checkout attempt. Please try again." },
        { status: 503 }
      );
    }
    if (prior) {
      if (prior.provider_checkout_id) {
        return NextResponse.json({ status: prior.status, checkoutRequestId: prior.provider_checkout_id, reused: true });
      }
      return NextResponse.json({ error: "This checkout attempt has already been used. Start a new attempt." }, { status: 409 });
    }

    const { data: openMembershipAttempts, error: openMembershipAttemptsError } = await db.from("payment_transactions")
      .select("id,status,provider_checkout_id,metadata")
      .eq("payer_id", profile.id).eq("order_type", "membership")
      .in("status", ["initiated", "pending"]).order("created_at", { ascending: false }).limit(2);
    if (openMembershipAttemptsError) return NextResponse.json({ error: "An earlier membership payment could not be checked. Do not start another payment yet." }, { status: 503 });
    if (openMembershipAttempts?.length) {
      if (openMembershipAttempts.length === 1 &&
          (openMembershipAttempts[0].metadata as { plan_key?: string } | null)?.plan_key === planKey &&
          openMembershipAttempts[0].provider_checkout_id) {
        return NextResponse.json({ status: openMembershipAttempts[0].status, checkoutRequestId: openMembershipAttempts[0].provider_checkout_id, reused: true });
      }
      return NextResponse.json({ error: "A previous membership payment is still unresolved. Confirm its status before starting another membership payment." }, { status: 409 });
    }

    const { data: payment, error: paymentError } = await db.from("payment_transactions").insert({
      payer_id: profile.id,
      provider: "mpesa",
      amount_kes: amountKes,
      amount_original: amountKes,
      currency: "KES",
      exchange_rate_kes: 1,
      order_type: "membership",
      revenue_stream_key: "premium_learner_memberships",
      idempotency_key: idempotencyKey,
      status: "initiated",
      metadata: { phone_number: phone, plan_key: planKey },
    }).select("id").single();
    if (paymentError || !payment) {
      return NextResponse.json({ error: "Could not create a payment attempt. Refresh and try again." }, { status: 409 });
    }

    try {
      const providerResponse = await initiateMpesaStk({
        phone, amountKes, accountReference: "SSA" + payment.id.slice(0, 8),
      });
      await persistMpesaStkAcceptance({ db, paymentId: payment.id, response: providerResponse });
      return NextResponse.json({
        status: "pending",
        checkoutRequestId: providerResponse.CheckoutRequestID,
        message: providerResponse.CustomerMessage || "Check your phone and enter your M-Pesa PIN to approve the payment.",
      });
    } catch (error) {
      if (error instanceof Error && (error.message === "PAYMENT_REFERENCE_SAVE_FAILED" || error.message === "MPESA_SUBMISSION_UNKNOWN")) {
        await db.from("payment_transactions").update({ failure_code: error.message, updated_at: new Date().toISOString() }).eq("id", payment.id);
        return NextResponse.json({ error: "Safaricom's response could not be confirmed or saved. This attempt is held for reconciliation; do not start another payment." }, { status: 503 });
      }
      await db.from("payment_transactions").update({
        status: "failed", failure_code: "MPESA_REQUEST_FAILED", updated_at: new Date().toISOString(),
      }).eq("id", payment.id);
      return NextResponse.json({ error: "M-Pesa could not start the payment prompt. Check the number and try again." }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: "Your session could not be verified. Sign in again." }, { status: 401 });
  }
}

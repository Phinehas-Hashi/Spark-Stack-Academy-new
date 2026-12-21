import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getXdigitexPaymentStatus } from "@/lib/payments/xdigitex";
import { academyEmailTemplate, queueAcademyEmail } from "@/lib/email/brevo";

export const runtime = "nodejs";

type XdigitexWebhook = {
  event?: string;
  reference?: string;
  status?: string;
  amount?: number | string;
  currency?: string;
  fee?: number | string;
  net_amount?: number | string;
};

const allowedEvents = new Set(["payment.completed", "payment.failed"]);

function numericAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export async function POST(request: Request) {
  // Provider callbacks must never settle transactions from a Preview deployment.
  if (process.env.VERCEL_ENV === "preview") {
    return NextResponse.json({ error: "Payment webhooks are disabled in Preview." }, { status: 403 });
  }
  let payload: XdigitexWebhook;
  try {
    payload = await request.json() as XdigitexWebhook;
  } catch {
    return NextResponse.json({ error: "Invalid webhook JSON." }, { status: 400 });
  }

  const event = typeof payload.event === "string" ? payload.event : "";
  const reference = typeof payload.reference === "string" ? payload.reference.trim() : "";
  if (!allowedEvents.has(event) || !/^[A-Za-z0-9_-]{4,100}$/.test(reference)) {
    return NextResponse.json({ error: "Unsupported webhook event or reference." }, { status: 400 });
  }

  const eventKey = createHash("sha256").update(event + ":" + reference).digest("hex");
  const db = createSupabaseAdminClient();
  const { error: inboxError } = await db.from("xdigitex_webhook_inbox").upsert({
    event_key: eventKey,
    provider_reference: reference,
    event_type: event,
    payload,
    processing_status: "pending_verification",
    attempts: 0,
    last_error: null,
  }, { onConflict: "event_key", ignoreDuplicates: true });

  if (inboxError) {
    console.error("Xdigitex webhook inbox write failed", { code: inboxError.code ?? null });
    return NextResponse.json({ error: "Webhook could not be recorded." }, { status: 503 });
  }

  const { data: payment, error: paymentError } = await db.from("payment_transactions")
    .select("id,status,amount_kes,currency,provider_checkout_id,order_type,payer_id")
    .eq("provider", "xdigitex")
    .eq("provider_checkout_id", reference)
    .maybeSingle();

  if (paymentError) {
    console.error("Xdigitex payment lookup failed", { code: paymentError.code ?? null });
    return NextResponse.json({ error: "Payment reconciliation is temporarily unavailable." }, { status: 503 });
  }

  if (!payment) {
    await db.from("xdigitex_webhook_inbox").update({
      processing_status: "waiting_for_payment",
      attempts: 1,
      last_error: "Provider reference has not been persisted to a local payment yet.",
    }).eq("event_key", eventKey);
    return NextResponse.json({ received: true, status: "waiting_for_payment" }, { status: 202 });
  }

  let verified;
  try {
    verified = await getXdigitexPaymentStatus(reference);
  } catch (error) {
    console.error("Xdigitex authenticated status lookup failed", {
      reference,
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
    await db.from("xdigitex_webhook_inbox").update({
      processing_status: "failed",
      attempts: 1,
      last_error: "Authenticated provider status lookup failed.",
    }).eq("event_key", eventKey);
    return NextResponse.json({ error: "Provider status could not be verified; retry later." }, { status: 503 });
  }

  const providerAmount = numericAmount(verified.amount);
  const webhookAmount = numericAmount(payload.amount);
  const providerCurrency = String(verified.currency || "").toUpperCase();
  const expectedCurrency = String(payment.currency || "").toUpperCase();
  const statusMatchesEvent =
    (event === "payment.completed" && verified.status === "completed") ||
    (event === "payment.failed" && verified.status === "failed");
  const amountMatches =
    providerAmount !== null &&
    Math.round(providerAmount * 100) === Math.round(Number(payment.amount_kes) * 100) &&
    (webhookAmount === null || Math.round(webhookAmount * 100) === Math.round(providerAmount * 100));
  const currencyMatches = providerCurrency === expectedCurrency && expectedCurrency === "KES";

  if (!statusMatchesEvent || !amountMatches || !currencyMatches || verified.reference !== reference) {
    await db.from("xdigitex_webhook_inbox").update({
      processing_status: "rejected",
      attempts: 1,
      last_error: "Provider status, event, reference, amount, or currency did not match the local payment.",
    }).eq("event_key", eventKey);
    console.warn("Xdigitex webhook rejected after provider verification", {
      reference, providerStatus: verified.status, event, providerCurrency, expectedCurrency,
    });
    return NextResponse.json({ received: true, status: "rejected_for_reconciliation" }, { status: 202 });
  }

  const { error: verifiedError } = await db.from("xdigitex_webhook_inbox").update({
    processing_status: "verified",
    attempts: 1,
    last_error: null,
    verified_at: new Date().toISOString(),
  }).eq("event_key", eventKey);

  if (verifiedError) {
    console.error("Xdigitex verified webhook state could not be saved", { code: verifiedError.code ?? null });
    return NextResponse.json({ error: "Verified event could not be persisted; retry later." }, { status: 503 });
  }

  // The authenticated status response, not the webhook payload, is passed to
  // the atomic provider-specific settlement function. Xdigitex references are
  // retained as provider references; no M-Pesa receipt or phone is supplied.
  const settlementArgs = {
    p_checkout_request_id: reference,
    p_result_code: event === "payment.completed" ? 0 : 1,
    p_result_desc: `Authenticated Xdigitex status: ${verified.status}`,
    p_amount: providerAmount,
    p_receipt: reference,
    p_phone: null,
    p_payload: verified,
  };
  const { data: settlement, error: settlementError } =
    payment.order_type === "digital_product" || payment.order_type === "verification_plus"
      ? await db.rpc("process_xdigitex_extended_payment", {
          p_checkout_request_id: reference,
          p_result_code: settlementArgs.p_result_code,
          p_result_desc: settlementArgs.p_result_desc,
          p_amount: providerAmount,
          p_receipt: reference,
          p_payload: verified,
        })
      : await db.rpc("process_xdigitex_payment", settlementArgs);

  if (settlementError) {
    console.error("Xdigitex atomic settlement failed", {
      reference,
      code: settlementError.code ?? null,
      message: settlementError.message,
    });
    await db.from("xdigitex_webhook_inbox").update({
      processing_status: "failed",
      attempts: 2,
      last_error: "Atomic settlement failed and requires retry or reconciliation.",
    }).eq("event_key", eventKey);
    return NextResponse.json({ error: "Payment was verified but settlement could not be completed; retry required." }, { status: 503 });
  }

  const settlementStatus = typeof settlement?.status === "string" ? settlement.status : "unknown";
  const terminalStatuses = new Set(["succeeded", "duplicate", "failed", "cancelled", "ignored"]);
  const inboxStatus = terminalStatuses.has(settlementStatus) ? "processed" : "rejected";
  const { error: inboxUpdateError } = await db.from("xdigitex_webhook_inbox").update({
    processing_status: inboxStatus,
    attempts: 2,
    last_error: inboxStatus === "processed" ? null : String(settlement?.reason || settlementStatus).slice(0, 240),
    processed_at: inboxStatus === "processed" ? new Date().toISOString() : null,
  }).eq("event_key", eventKey);

  if (inboxUpdateError) {
    console.error("Xdigitex inbox final state could not be saved", { reference, code: inboxUpdateError.code ?? null });
    return NextResponse.json({ error: "Settlement result could not be recorded; reconciliation required." }, { status: 503 });
  }

  if (inboxStatus !== "processed") {
    console.warn("Xdigitex payment requires manual reconciliation", {
      reference,
      settlementStatus,
      reason: settlement?.reason ?? null,
    });
    return NextResponse.json({ received: true, status: "rejected_for_reconciliation" }, { status: 202 });
  }

  if (settlementStatus === "succeeded") {
    try {
      const { data: payer } = await db.from("profiles").select("id,email,full_name,firebase_uid").eq("id", payment.payer_id).maybeSingle();
      if (payer?.email) {
        const subject = "Payment confirmed — Spark Stack Academy";
        const message = `Hello ${payer.full_name}, your payment of KSh ${Number(payment.amount_kes).toLocaleString("en-KE")} has been confirmed. Your Academy order has been processed.`;
        const template = academyEmailTemplate(subject, message);
        await queueAcademyEmail({ to: payer.email, firebaseUid: payer.firebase_uid, profileId: payer.id, category: "transactional", subject, ...template, dedupeKey: `payment-success:${payment.id}` });
      }
    } catch (emailError) {
      console.error("Payment confirmation email could not be queued:", emailError instanceof Error ? emailError.message : "Unknown error");
    }
  }

  return NextResponse.json({
    received: true,
    status: settlementStatus,
    paymentId: settlement?.payment_id ?? null,
    orderType: settlement?.order_type ?? null,
  }, { status: 200 });
}

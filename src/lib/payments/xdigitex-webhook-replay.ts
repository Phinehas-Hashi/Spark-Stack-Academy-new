import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getXdigitexPaymentStatus } from "@/lib/payments/xdigitex";

type WebhookEvent = "payment.completed" | "payment.failed";
type AdminDb = ReturnType<typeof createSupabaseAdminClient>;

function numericAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

async function settleVerifiedEvent(db: AdminDb, reference: string, event: WebhookEvent) {
  const { data: payment, error } = await db.from("payment_transactions")
    .select("id,status,amount_kes,currency,order_type")
    .eq("provider", "xdigitex").eq("provider_checkout_id", reference).maybeSingle();
  if (error) throw new Error("XDIGITEX_PAYMENT_LOOKUP_FAILED");
  if (!payment) return { status: "waiting_for_payment" };

  const verified = await getXdigitexPaymentStatus(reference);
  if (verified.status === "pending" || verified.status === "processing") return { status: "pending" };
  const amount = numericAmount(verified.amount);
  const eventMatches = (event === "payment.completed" && verified.status === "completed") ||
    (event === "payment.failed" && verified.status === "failed");
  if (!eventMatches || verified.reference !== reference ||
      verified.currency?.toUpperCase() !== "KES" || payment.currency !== "KES" ||
      amount === null || Math.round(amount * 100) !== Math.round(Number(payment.amount_kes) * 100)) {
    return { status: "rejected", reason: "provider_status_reference_amount_or_currency_mismatch" };
  }

  if (payment.order_type === "digital_product" || payment.order_type === "verification_plus") {
    const { data, error: settlementError } = await db.rpc("process_xdigitex_extended_payment", {
      p_checkout_request_id: reference,
      p_result_code: event === "payment.completed" ? 0 : 1,
      p_result_desc: "Authenticated Xdigitex status: " + verified.status,
      p_amount: amount,
      p_receipt: reference,
      p_payload: verified,
    });
    if (settlementError) throw new Error("XDIGITEX_EXTENDED_SETTLEMENT_FAILED");
    return data ?? { status: "unknown" };
  }

  const { data, error: settlementError } = await db.rpc("process_xdigitex_payment", {
    p_checkout_request_id: reference,
    p_result_code: event === "payment.completed" ? 0 : 1,
    p_result_desc: "Authenticated Xdigitex status: " + verified.status,
    p_amount: amount,
    p_receipt: reference,
    p_phone: null,
    p_payload: verified,
  });
  if (settlementError) throw new Error("XDIGITEX_SETTLEMENT_FAILED");
  return data ?? { status: "unknown" };
}

/**
 * A provider webhook can arrive after payment initiation but before the provider
 * reference is persisted locally. Replay those durable inbox records immediately
 * after the checkout reference is saved.
 */
export async function replayWaitingXdigitexWebhooks(db: AdminDb, reference: string) {
  const { data: events, error } = await db.from("xdigitex_webhook_inbox")
    .select("event_key,event_type")
    .eq("provider_reference", reference)
    .eq("processing_status", "waiting_for_payment")
    .limit(10);
  if (error || !events?.length) {
    if (error) console.error("Xdigitex waiting-webhook lookup failed", { code: error.code ?? null });
    return;
  }

  for (const event of events) {
    if (event.event_type !== "payment.completed" && event.event_type !== "payment.failed") continue;
    try {
      const result = await settleVerifiedEvent(db, reference, event.event_type);
      const status = typeof result.status === "string" ? result.status : "unknown";
      const processed = ["succeeded", "duplicate", "failed", "cancelled", "ignored"].includes(status);
      await db.from("xdigitex_webhook_inbox").update({
        processing_status: processed ? "processed" : status === "rejected" ? "rejected" : "pending_verification",
        attempts: 2,
        last_error: processed ? null : String(result.reason || status).slice(0, 240),
        verified_at: processed ? new Date().toISOString() : null,
        processed_at: processed ? new Date().toISOString() : null,
      }).eq("event_key", event.event_key);
    } catch (error) {
      console.error("Xdigitex waiting webhook replay failed", {
        reference,
        reason: error instanceof Error ? error.message : "UNKNOWN",
      });
      await db.from("xdigitex_webhook_inbox").update({
        processing_status: "failed",
        attempts: 2,
        last_error: "Authenticated provider verification or atomic settlement failed during automatic replay.",
      }).eq("event_key", event.event_key);
    }
  }
}

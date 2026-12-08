import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getXdigitexPaymentStatus } from "@/lib/payments/xdigitex";

export const runtime = "nodejs";
export const maxDuration = 60;

type InboxEvent = {
  id: string;
  event_key: string;
  provider_reference: string;
  event_type: "payment.completed" | "payment.failed";
  attempts: number;
};

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const token = supplied.slice(7);
  const left = Buffer.from(token);
  const right = Buffer.from(secret);
  return left.length === right.length && timingSafeEqual(left, right);
}

function amount(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Recovers durable webhook deliveries which were waiting for the local checkout
 * reference, failed during provider verification, or failed during settlement.
 * The webhook payload is never used as proof of payment; authenticated status is.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (process.env.VERCEL_ENV === "preview") {
    return NextResponse.json({ error: "XDigi recovery is disabled in Preview." }, { status: 403 });
  }

  const db = createSupabaseAdminClient();
  const { data: events, error } = await db.from("xdigitex_webhook_inbox")
    .select("id,event_key,provider_reference,event_type,attempts")
    .in("processing_status", ["waiting_for_payment", "pending_verification", "verified", "failed"])
    .order("received_at", { ascending: true })
    .limit(40);
  if (error) return NextResponse.json({ error: "Recovery queue could not be loaded." }, { status: 503 });

  const results: Array<{ eventKey: string; status: string }> = [];
  for (const event of (events || []) as InboxEvent[]) {
    try {
      const { data: payment, error: paymentError } = await db.from("payment_transactions")
        .select("id,status,amount_kes,currency,order_type")
        .eq("provider", "xdigitex")
        .eq("provider_checkout_id", event.provider_reference)
        .maybeSingle();
      if (paymentError) throw new Error("payment_lookup_failed");
      if (!payment) {
        await db.from("xdigitex_webhook_inbox").update({
          processing_status: "waiting_for_payment",
          attempts: event.attempts + 1,
          last_error: "Local payment reference is not available yet.",
        }).eq("id", event.id);
        results.push({ eventKey: event.event_key, status: "waiting_for_payment" });
        continue;
      }

      const verified = await getXdigitexPaymentStatus(event.provider_reference);
      if (verified.status === "pending" || verified.status === "processing") {
        await db.from("xdigitex_webhook_inbox").update({
          processing_status: "pending_verification",
          attempts: event.attempts + 1,
          last_error: "Provider still reports payment as pending.",
        }).eq("id", event.id);
        results.push({ eventKey: event.event_key, status: "pending" });
        continue;
      }

      const eventMatches =
        (event.event_type === "payment.completed" && verified.status === "completed") ||
        (event.event_type === "payment.failed" && verified.status === "failed");
      const providerAmount = amount(verified.amount);
      const matches = eventMatches &&
        verified.reference === event.provider_reference &&
        verified.currency?.toUpperCase() === "KES" &&
        payment.currency === "KES" &&
        providerAmount !== null &&
        Math.round(providerAmount * 100) === Math.round(Number(payment.amount_kes) * 100);
      if (!matches) {
        await db.from("xdigitex_webhook_inbox").update({
          processing_status: "rejected",
          attempts: event.attempts + 1,
          last_error: "Authenticated provider event, reference, amount, or currency mismatch.",
        }).eq("id", event.id);
        results.push({ eventKey: event.event_key, status: "rejected" });
        continue;
      }

      await db.from("xdigitex_webhook_inbox").update({
        processing_status: "verified",
        attempts: event.attempts + 1,
        verified_at: new Date().toISOString(),
        last_error: null,
      }).eq("id", event.id);

      const args = {
        p_checkout_request_id: event.provider_reference,
        p_result_code: event.event_type === "payment.completed" ? 0 : 1,
        p_result_desc: "Authenticated XDigi recovery status: " + verified.status,
        p_amount: providerAmount,
        p_receipt: event.provider_reference,
        p_phone: null,
        p_payload: verified,
      };
      const { data: settlement, error: settlementError } =
        payment.order_type === "digital_product" || payment.order_type === "verification_plus"
          ? await db.rpc("process_xdigitex_extended_payment", {
              p_checkout_request_id: args.p_checkout_request_id,
              p_result_code: args.p_result_code,
              p_result_desc: args.p_result_desc,
              p_amount: args.p_amount,
              p_receipt: args.p_receipt,
              p_payload: args.p_payload,
            })
          : await db.rpc("process_xdigitex_payment", args);
      if (settlementError) throw new Error("atomic_settlement_failed");

      const status = typeof settlement?.status === "string" ? settlement.status : "unknown";
      const terminal = ["succeeded", "duplicate", "failed", "cancelled", "ignored"].includes(status);
      await db.from("xdigitex_webhook_inbox").update({
        processing_status: terminal ? "processed" : "failed",
        attempts: event.attempts + 2,
        last_error: terminal ? null : String(settlement?.reason || status).slice(0, 240),
        processed_at: terminal ? new Date().toISOString() : null,
      }).eq("id", event.id);
      results.push({ eventKey: event.event_key, status: terminal ? status : "reconciliation_required" });
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : "recovery_failed";
      await db.from("xdigitex_webhook_inbox").update({
        processing_status: "failed",
        attempts: event.attempts + 1,
        last_error: reason.slice(0, 240),
      }).eq("id", event.id);
      results.push({ eventKey: event.event_key, status: "retryable_failure" });
    }
  }

  return NextResponse.json({
    scanned: events?.length || 0,
    recovered: results.filter(x => ["succeeded", "duplicate", "failed", "cancelled", "ignored"].includes(x.status)).length,
    results,
  });
}

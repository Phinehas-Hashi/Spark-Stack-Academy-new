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
  claim_token: string;
};

const MAX_ATTEMPTS = 8;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const left = Buffer.from(supplied.slice(7));
  const right = Buffer.from(secret);
  return left.length === right.length && timingSafeEqual(left, right);
}

function amount(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function retryAt(attempts: number) {
  // Exponential retry: 1, 2, 4, 8... minutes, capped at six hours.
  const minutes = Math.min(360, 2 ** Math.max(0, attempts - 1));
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (process.env.VERCEL_ENV === "preview") {
    return NextResponse.json({ error: "XDigi recovery is disabled in Preview." }, { status: 403 });
  }

  const db = createSupabaseAdminClient();
  const { data: events, error } = await db.rpc("claim_xdigitex_recovery_events", { p_batch_size: 40 });
  if (error) {
    console.error("XDigi recovery claim failed", { code: error.code ?? null });
    return NextResponse.json({ error: "Recovery queue could not be claimed." }, { status: 503 });
  }

  const results: Array<{ eventKey: string; status: string }> = [];
  for (const event of (events || []) as InboxEvent[]) {
    const owned = () => db.from("xdigitex_webhook_inbox")
      .update
      .bind(db.from("xdigitex_webhook_inbox"));
    const save = async (values: Record<string, unknown>) => {
      const { error: updateError } = await db.from("xdigitex_webhook_inbox")
        .update(values)
        .eq("id", event.id)
        .eq("claim_token", event.claim_token);
      if (updateError) throw new Error("inbox_state_update_failed");
    };
    try {
      const { data: payment, error: paymentError } = await db.from("payment_transactions")
        .select("id,status,amount_kes,currency,order_type")
        .eq("provider", "xdigitex")
        .eq("provider_checkout_id", event.provider_reference)
        .maybeSingle();
      if (paymentError) throw new Error("payment_lookup_failed");

      if (!payment) {
        if (event.attempts >= MAX_ATTEMPTS) {
          await save({ processing_status: "dead_lettered", dead_lettered_at: new Date().toISOString(),
            last_error: "Local payment reference remained unavailable after maximum retries.",
            claim_token: null, claimed_at: null });
          results.push({ eventKey: event.event_key, status: "dead_lettered" });
        } else {
          await save({ processing_status: "waiting_for_payment", next_retry_at: retryAt(event.attempts),
            last_error: "Local payment reference is not available yet.", claim_token: null, claimed_at: null });
          results.push({ eventKey: event.event_key, status: "waiting_for_payment" });
        }
        continue;
      }

      const verified = await getXdigitexPaymentStatus(event.provider_reference);
      if (verified.status === "pending" || verified.status === "processing") {
        if (event.attempts >= MAX_ATTEMPTS) {
          await save({ processing_status: "dead_lettered", dead_lettered_at: new Date().toISOString(),
            last_error: "Provider payment remained pending after maximum retries.",
            claim_token: null, claimed_at: null });
          results.push({ eventKey: event.event_key, status: "dead_lettered" });
        } else {
          await save({ processing_status: "pending_verification", next_retry_at: retryAt(event.attempts),
            last_error: "Provider still reports payment as pending.", claim_token: null, claimed_at: null });
          results.push({ eventKey: event.event_key, status: "pending" });
        }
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
        await save({ processing_status: "rejected",
          last_error: "Authenticated provider event, reference, amount, or currency mismatch.",
          claim_token: null, claimed_at: null });
        results.push({ eventKey: event.event_key, status: "rejected" });
        continue;
      }

      await save({ processing_status: "verified", verified_at: new Date().toISOString(), last_error: null });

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
      const successfulTerminal = ["succeeded", "duplicate", "failed", "cancelled", "ignored"].includes(status);
      if (successfulTerminal) {
        await save({ processing_status: "processed", processed_at: new Date().toISOString(),
          last_error: null, claim_token: null, claimed_at: null });
        results.push({ eventKey: event.event_key, status });
      } else if (status === "rejected") {
        await save({ processing_status: "rejected",
          last_error: String(settlement?.reason || "Settlement rejected.").slice(0, 240),
          claim_token: null, claimed_at: null });
        results.push({ eventKey: event.event_key, status: "rejected" });
      } else {
        throw new Error("settlement_requires_reconciliation");
      }
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : "recovery_failed";
      const exhausted = event.attempts >= MAX_ATTEMPTS;
      try {
        await save({
          processing_status: exhausted ? "dead_lettered" : "failed",
          next_retry_at: exhausted ? new Date().toISOString() : retryAt(event.attempts),
          dead_lettered_at: exhausted ? new Date().toISOString() : null,
          last_error: reason.slice(0, 240),
          claim_token: null,
          claimed_at: null,
        });
      } catch (persistError) {
        console.error("XDigi recovery state persistence failed", {
          eventKey: event.event_key,
          reason: persistError instanceof Error ? persistError.message : "unknown",
        });
      }
      results.push({ eventKey: event.event_key, status: exhausted ? "dead_lettered" : "retryable_failure" });
    }
  }

  return NextResponse.json({
    scanned: events?.length || 0,
    processed: results.filter(x => ["succeeded", "duplicate", "failed", "cancelled", "ignored"].includes(x.status)).length,
    deadLettered: results.filter(x => x.status === "dead_lettered").length,
    results,
  });
}

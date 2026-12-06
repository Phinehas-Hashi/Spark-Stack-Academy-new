import "server-only";

import type { MpesaStkPushResponse } from "@/lib/payments/mpesa";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

type AdminDb = ReturnType<typeof createSupabaseAdminClient>;

/**
 * Persist Daraja's accepted STK reference before returning a pending response.
 * The callback replay closes the race where Safaricom calls back before the
 * checkout reference has been stored. A persistence failure is deliberately
 * surfaced as an uncertain attempt; callers must never retry the STK request.
 */
export async function persistMpesaStkAcceptance(input: {
  db: AdminDb;
  paymentId: string;
  response: MpesaStkPushResponse;
}) {
  const { db, paymentId, response } = input;
  if (!response.CheckoutRequestID) {
    throw new Error("MPESA_SUBMISSION_UNKNOWN");
  }

  const { error } = await db.from("payment_transactions").update({
    status: "pending",
    provider_checkout_id: response.CheckoutRequestID,
    provider_payment_id: response.MerchantRequestID || null,
    provider_payload: response,
    updated_at: new Date().toISOString(),
  }).eq("id", paymentId);

  if (error) throw new Error("PAYMENT_REFERENCE_SAVE_FAILED");

  const { error: replayError } = await db.rpc("replay_mpesa_callback_inbox", {
    p_checkout_request_id: response.CheckoutRequestID,
  });
  if (replayError) {
    // The durable inbox remains available for the status/recovery path.
    console.error("M-Pesa early callback replay deferred", {
      paymentId,
      checkoutRequestId: response.CheckoutRequestID,
    });
  }

  return response.CheckoutRequestID;
}

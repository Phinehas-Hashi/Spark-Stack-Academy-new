import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type StkCallbackPayload = {
  Body?: {
    stkCallback?: {
      CheckoutRequestID?: string;
      ResultCode?: number | string;
      ResultDesc?: string;
      CallbackMetadata?: {
        Item?: Array<{ Name?: string; Value?: unknown }>;
      };
    };
  };
};

const knownStatuses = new Set([
  "succeeded", "duplicate", "failed", "cancelled",
  "ignored", "rejected", "unknown", "not_found",
]);

function validToken(received: string | null) {
  const expected = process.env.MPESA_CALLBACK_TOKEN;
  if (!expected || !received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  if (!validToken(url.searchParams.get("token"))) {
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Unauthorized" }, { status: 401 });
  }

  let payload: StkCallbackPayload;
  try {
    payload = await request.json() as StkCallbackPayload;
  } catch {
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid JSON" }, { status: 400 });
  }

  const callback = payload.Body?.stkCallback;
  const resultCode = Number(callback?.ResultCode);
  const checkoutRequestId = callback?.CheckoutRequestID?.trim();

  if (!checkoutRequestId || callback?.ResultCode == null || !Number.isSafeInteger(resultCode)) {
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback payload" }, { status: 400 });
  }

  const items = callback.CallbackMetadata?.Item ?? [];
  const metadata = Object.fromEntries(
    items
      .filter((item): item is { Name: string; Value?: unknown } => typeof item.Name === "string")
      .map(item => [item.Name, item.Value] as [string, unknown])
  );

  const amount = metadata.Amount == null ? null : Number(metadata.Amount);
  if (amount !== null && (!Number.isFinite(amount) || amount <= 0)) {
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid callback amount" }, { status: 400 });
  }

  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("process_mpesa_callback_dispatch", {
    p_checkout_request_id: checkoutRequestId,
    p_result_code: resultCode,
    p_result_desc: callback.ResultDesc || "",
    p_amount: amount,
    p_receipt: metadata.MpesaReceiptNumber == null ? null : String(metadata.MpesaReceiptNumber),
    p_phone: metadata.PhoneNumber == null ? null : String(metadata.PhoneNumber),
    p_payload: payload,
  });

  if (error) {
    console.error("M-Pesa callback dispatch failed", {
      checkoutRequestId,
      code: error.code ?? null,
      message: error.message,
    });
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Settlement processing failed; callback may be retried" },
      { status: 500 }
    );
  }

  const status = data?.status;
  if (typeof status !== "string" || !knownStatuses.has(status)) {
    console.error("Unexpected M-Pesa callback dispatcher response", { checkoutRequestId, data });
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Unexpected settlement response" }, { status: 500 });
  }

  if (status === "rejected" || status === "unknown" || status === "not_found") {
    console.warn("M-Pesa callback requires reconciliation", {
      checkoutRequestId,
      status,
      reason: data?.reason ?? null,
    });
  }

  // Do not acknowledge an unmatched checkout: the STK reference may still be
  // racing with the checkout persistence write. Ask the provider to retry.
  if (status === "not_found" || status === "unknown") {
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Checkout reference not yet available; retry callback" },
      { status: 503 }
    );
  }

  // Rejected callbacks are durably processed as reconciliation cases by the
  // order-specific settlement function; they must not grant access.
  return NextResponse.json({
    ResultCode: 0,
    ResultDesc: status === "rejected" ? "Received for reconciliation" : "Accepted",
  });
}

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
  "succeeded",
  "duplicate",
  "failed",
  "cancelled",
  "ignored",
  "rejected",
  "unknown",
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
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Unauthorized" },
      { status: 401 }
    );
  }

  let payload: StkCallbackPayload;

  try {
    payload = await request.json() as StkCallbackPayload;
  } catch {
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Invalid JSON" },
      { status: 400 }
    );
  }

  const callback = payload.Body?.stkCallback;
  const resultCode = Number(callback?.ResultCode);

  if (
    !callback?.CheckoutRequestID ||
    callback.ResultCode == null ||
    !Number.isInteger(resultCode)
  ) {
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Invalid callback payload" },
      { status: 400 }
    );
  }

  console.info("M-Pesa callback received", { checkoutRequestId: callback.CheckoutRequestID, resultCode });\n\n  const items = callback.CallbackMetadata?.Item ?? [];

  const metadata = Object.fromEntries(
    items
      .filter(
        (item): item is { Name: string; Value?: unknown } =>
          typeof item.Name === "string"
      )
      .map(item => [item.Name, item.Value] as [string, unknown])
  );

  const db = createSupabaseAdminClient();

  const callbackArgs = {
    p_checkout_request_id: callback.CheckoutRequestID,
    p_result_code: resultCode,
    p_result_desc: callback.ResultDesc || "",
    p_amount: metadata.Amount == null ? null : Number(metadata.Amount),
    p_receipt:
      metadata.MpesaReceiptNumber == null
        ? null
        : String(metadata.MpesaReceiptNumber),
    p_phone:
      metadata.PhoneNumber == null
        ? null
        : String(metadata.PhoneNumber),
    p_payload: payload,
  };

  // Verified Plus subscriptions have their own atomic entitlement settlement.
  const { data: verifiedPlusResult, error: verifiedPlusError } = await db.rpc(
    "process_mpesa_verified_plus_callback",
    callbackArgs
  );
  if (verifiedPlusError && verifiedPlusError.code !== "PGRST202" && verifiedPlusError.code !== "42883") {
    console.error("Verified Plus callback settlement failed", verifiedPlusError.message);
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Settlement processing failed" },
      { status: 500 }
    );
  }
  if (!verifiedPlusError && verifiedPlusResult?.status !== "not_found") {
    const status = verifiedPlusResult?.status;
    if (typeof status !== "string" || !knownStatuses.has(status)) {
      console.error("Unexpected Verified Plus callback response", verifiedPlusResult);
      return NextResponse.json(
        { ResultCode: 1, ResultDesc: "Unexpected settlement response" },
        { status: 500 }
      );
    }
    if (status === "rejected" || status === "unknown") {
      console.warn("Verified Plus callback requires reconciliation", {
        checkoutRequestId: callback.CheckoutRequestID, status, reason: verifiedPlusResult?.reason,
      });
    }
    return NextResponse.json({
      ResultCode: 0,
      ResultDesc: status === "rejected" || status === "unknown" ? "Received for reconciliation" : "Accepted",
    });
  }

  // Digital products use their own entitlement and ledger settlement path.
  // All existing course, membership, assessment, certificate and institution
  // settlement continues through the established callback function.
  const { data: digitalResult, error: digitalError } = await db.rpc(
    "process_mpesa_digital_product_callback",
    callbackArgs
  );
  // Until the new entitlement migration is applied, preserve the existing
  // callback path for all payment types. PostgREST reports a missing RPC as
  // PGRST202; other errors must fail closed rather than bypass settlement.
  if (digitalError && digitalError.code !== "PGRST202" && digitalError.code !== "42883") {
    console.error("Digital product callback settlement failed", digitalError.message);
    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Settlement processing failed" },
      { status: 500 }
    );
  }

  const isDigitalProduct = !digitalError && digitalResult?.status !== "not_found";
  const { data, error } = isDigitalProduct
    ? { data: digitalResult, error: null }
    : await db.rpc("process_mpesa_stk_callback", callbackArgs);

  if (error) {
    console.error("M-Pesa callback settlement failed", error.message);

    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Settlement processing failed" },
      { status: 500 }
    );
  }

  const status = data?.status;

  if (typeof status !== "string" || !knownStatuses.has(status)) {
    console.error("Unexpected M-Pesa callback RPC response", data);

    return NextResponse.json(
      { ResultCode: 1, ResultDesc: "Unexpected settlement response" },
      { status: 500 }
    );
  }

  if (status === "rejected" || status === "unknown") {
    console.warn("M-Pesa callback requires reconciliation", {
      checkoutRequestId: callback.CheckoutRequestID,
      status,
      reason: data?.reason,
    });
  }

  return NextResponse.json({
    ResultCode: 0,
    ResultDesc:
      status === "rejected" || status === "unknown"
        ? "Received for reconciliation"
        : "Accepted",
  });
}

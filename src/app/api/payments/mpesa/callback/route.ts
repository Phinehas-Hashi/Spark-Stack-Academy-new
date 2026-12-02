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
      CallbackMetadata?: { Item?: Array<{ Name?: string; Value?: unknown }> };
    };
  };
};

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
  try { payload = await request.json() as StkCallbackPayload; }
  catch { return NextResponse.json({ ResultCode: 1, ResultDesc: "Invalid JSON" }, { status: 400 }); }

  const callback = payload.Body?.stkCallback;
  if (!callback?.CheckoutRequestID || !Number.isInteger(Number(callback.ResultCode))) {
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Callback ignored" });
  }

  const items = callback.CallbackMetadata?.Item ?? [];
  const metadata = Object.fromEntries(items
    .filter((item): item is { Name: string; Value?: unknown } => typeof item.Name === "string")
    .map(item => [item.Name, item.Value] as [string, unknown]));
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("process_mpesa_stk_callback", {
    p_checkout_request_id: callback.CheckoutRequestID,
    p_result_code: Number(callback.ResultCode),
    p_result_desc: callback.ResultDesc || "",
    p_amount: metadata.Amount == null ? null : Number(metadata.Amount),
    p_receipt: metadata.MpesaReceiptNumber == null ? null : String(metadata.MpesaReceiptNumber),
    p_phone: metadata.PhoneNumber == null ? null : String(metadata.PhoneNumber),
    p_payload: payload,
  });

  if (error) {
    console.error("M-Pesa callback settlement failed", error.message);
    return NextResponse.json({ ResultCode: 1, ResultDesc: "Settlement processing failed" }, { status: 500 });
  }

  if (data?.status === "rejected" || data?.status === "unknown") {
    console.warn("M-Pesa callback was not matched", data);
  }
  return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
}

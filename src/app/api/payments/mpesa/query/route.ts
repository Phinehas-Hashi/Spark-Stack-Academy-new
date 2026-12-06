import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { queryMpesaStk } from "@/lib/payments/mpesa";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let profile;
  try {
    ({ profile } = await requireAcademyUser(["student", "institution_owner", "institution_staff", "instructor"]));
  } catch {
    return NextResponse.json({ error: "Sign in to check this payment." }, { status: 401 });
  }

  let body: { checkoutRequestId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid payment query request." }, { status: 400 });
  }

  const checkoutRequestId = String(body.checkoutRequestId ?? "").trim();
  if (!/^ws_CO_[A-Za-z0-9]+$/.test(checkoutRequestId)) {
    return NextResponse.json({ error: "Invalid checkout reference." }, { status: 400 });
  }

  const db = createSupabaseAdminClient();
  const { data: payment, error: paymentError } = await db
    .from("payment_transactions")
    .select("id,status,provider_checkout_id")
    .eq("provider", "mpesa")
    .eq("provider_checkout_id", checkoutRequestId)
    .eq("payer_id", profile.id)
    .maybeSingle();

  if (paymentError) {
    return NextResponse.json({ error: "Payment status could not be checked." }, { status: 503 });
  }
  if (!payment) {
    return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
  }

  // A callback may have arrived before the provider CheckoutRequestID was
  // saved. Replay any durably captured early callback before querying Daraja.
  const { error: replayError } = await db.rpc("replay_mpesa_callback_inbox", {
    p_checkout_request_id: checkoutRequestId,
  });
  if (replayError) {
    console.error("M-Pesa callback inbox replay failed", {
      checkoutRequestId,
      code: replayError.code ?? null,
    });
  }

  const { data: refreshedPayment, error: refreshError } = await db
    .from("payment_transactions")
    .select("id,status,provider_checkout_id")
    .eq("provider", "mpesa")
    .eq("provider_checkout_id", checkoutRequestId)
    .eq("payer_id", profile.id)
    .maybeSingle();
  if (refreshError || !refreshedPayment) {
    return NextResponse.json({ error: "Payment status could not be refreshed." }, { status: 503 });
  }
  if (refreshedPayment.status !== "pending" && refreshedPayment.status !== "initiated") {
    return NextResponse.json({ status: refreshedPayment.status, final: true });
  }
  if (payment.status !== "pending" && payment.status !== "initiated") {
    return NextResponse.json({ status: payment.status, final: true });
  }

  try {
    const provider = await queryMpesaStk(checkoutRequestId);
    const resultCode = provider.ResultCode == null ? null : Number(provider.ResultCode);
    let status = payment.status;

    // A query result without a receipt is never allowed to fulfil an order.
    // Successful settlement remains callback-driven and receipt-validated.
    if (resultCode !== null && Number.isInteger(resultCode) && resultCode !== 0) {
      status = resultCode === 1032 ? "cancelled" : "failed";
      const { error: updateError } = await db
        .from("payment_transactions")
        .update({
          status,
          failure_code: String(resultCode),
          provider_payload: provider,
          updated_at: new Date().toISOString(),
        })
        .eq("id", payment.id)
        .in("status", ["initiated", "pending"]);
      if (updateError) {
        return NextResponse.json({ error: "Provider result was received but could not be saved." }, { status: 503 });
      }
      return NextResponse.json({
        status,
        final: true,
        providerResult: provider.ResultDesc || provider.ResponseDescription || "Payment was not completed.",
      });
    }

    return NextResponse.json({
      status: "pending",
      final: false,
      providerResult: provider.ResultDesc || provider.ResponseDescription || "Safaricom has not returned a final result.",
      settlement: "A validated payment callback is required before Academy access is activated.",
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MPESA_QUERY_FAILED";
    console.error("M-Pesa status query failed", { checkoutRequestId, code });
    return NextResponse.json({ error: "Safaricom could not confirm this payment yet. It remains pending." }, { status: 502 });
  }
}

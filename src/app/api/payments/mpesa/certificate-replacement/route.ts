import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { initiateMpesaStk, normalizeKenyanPhone } from "@/lib/payments/mpesa";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const blocked = await getMaintenanceBlock(profile, "payments", "critical_write");
    if (blocked) return NextResponse.json({ error: blocked.message }, { status: 503 });
    const body = await request.json() as { replacementRequestId?: string; phone?: string; idempotencyKey?: string };
    const requestId = String(body.replacementRequestId || ""), key = String(body.idempotencyKey || "");
    if (!/^[0-9a-f-]{36}$/i.test(requestId) || !/^[0-9a-f-]{36}$/i.test(key)) return NextResponse.json({ error: "Invalid replacement checkout." }, { status: 400 });
    let phone: string;
    try { phone = normalizeKenyanPhone(String(body.phone || "")); } catch { return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number." }, { status: 400 }); }
    const db = createSupabaseAdminClient();
    const [{ data: replacement }, { data: stream }, { data: providerSetting }, { data: price }, { data: prior }] = await Promise.all([
      db.from("certificate_replacement_requests").select("id,certificate_id,status").eq("id", requestId).eq("student_id", profile.id).maybeSingle(),
      db.from("commercial_revenue_streams").select("status,enabled").eq("stream_key", "certificates_verification").maybeSingle(),
      db.from("commercial_settings").select("value").eq("setting_key", "payment_providers").maybeSingle(),
      db.from("commercial_price_catalogue").select("amount_kes,status,approved_at").eq("price_key", "certificate_replacement").maybeSingle(),
      db.from("payment_transactions").select("id,status,provider_checkout_id").eq("idempotency_key", key).eq("payer_id", profile.id).maybeSingle(),
    ]);
    if (!replacement || replacement.status !== "requested") return NextResponse.json({ error: "Replacement request is unavailable." }, { status: 404 });
    if (stream?.status !== "active" || stream.enabled !== true || price?.status !== "approved" || !price.amount_kes) return NextResponse.json({ error: "Certificate replacement payments require Founder price approval and revenue-stream activation." }, { status: 503 });
    const provider = (providerSetting?.value as { mpesa?: { enabled?: boolean; environment?: string; production_enabled?: boolean } } | null)?.mpesa;
    const env = process.env.MPESA_ENVIRONMENT || "sandbox";
    if (!provider?.enabled || provider.environment !== env || (env === "production" && provider.production_enabled !== true)) return NextResponse.json({ error: "M-Pesa is not enabled for this environment." }, { status: 503 });
    if (prior) {
      if (prior.provider_checkout_id) return NextResponse.json({ status: prior.status, checkoutRequestId: prior.provider_checkout_id, reused: true });
      return NextResponse.json({ error: "This checkout key has already been used." }, { status: 409 });
    }
    const { data: certificate } = await db.from("certificates").select("course_id").eq("id", replacement.certificate_id).eq("student_id", profile.id).eq("status", "active").maybeSingle();
    if (!certificate) return NextResponse.json({ error: "The original certificate is no longer active." }, { status: 409 });
    const amount = Number(price.amount_kes);
    const { data: payment, error } = await db.from("payment_transactions").insert({
      payer_id: profile.id, course_id: certificate.course_id, provider: "mpesa", amount_kes: amount,
      amount_original: amount, currency: "KES", exchange_rate_kes: 1, order_type: "certificate_replacement",
      revenue_stream_key: "certificates_verification", idempotency_key: key, status: "initiated",
      metadata: { phone_number: phone, replacement_request_id: replacement.id, price_key: "certificate_replacement", price_amount_kes: amount, price_approved_at: price.approved_at },
    }).select("id").single();
    if (error || !payment) return NextResponse.json({ error: "Could not create replacement payment." }, { status: 409 });
    try {
      const result = await initiateMpesaStk({ phone, amountKes: amount, accountReference: "SSAR" + payment.id.slice(0, 7) });
      const { error: updateError } = await db.from("payment_transactions").update({ status: "pending", provider_checkout_id: result.CheckoutRequestID, provider_payment_id: result.MerchantRequestID || null, provider_payload: result, updated_at: new Date().toISOString() }).eq("id", payment.id);
      if (updateError) throw new Error("PAYMENT_REFERENCE_SAVE_FAILED");
      await db.rpc("replay_mpesa_callback_inbox", { p_checkout_request_id: result.CheckoutRequestID });
      return NextResponse.json({ status: "pending", checkoutRequestId: result.CheckoutRequestID, message: result.CustomerMessage || "Approve the M-Pesa prompt on your phone." });
    } catch (error) {
      if (error instanceof Error && (error.message === "PAYMENT_REFERENCE_SAVE_FAILED" || error.message === "MPESA_SUBMISSION_UNKNOWN")) {
        await db.from("payment_transactions").update({ failure_code: error.message, updated_at: new Date().toISOString() }).eq("id", payment.id);
        return NextResponse.json({ error: "Safaricom's response could not be confirmed or saved. This attempt is held for reconciliation; do not start another payment." }, { status: 503 });
      }
      await db.from("payment_transactions").update({ status: "failed", failure_code: "MPESA_REQUEST_FAILED", updated_at: new Date().toISOString() }).eq("id", payment.id);
      return NextResponse.json({ error: "M-Pesa could not start this payment." }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: "Your session could not be verified." }, { status: 401 });
  }
}

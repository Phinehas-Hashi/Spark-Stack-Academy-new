import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getXdigitexPaymentStatus } from "@/lib/payments/xdigitex";
import { academyEmailTemplate, queueAcademyEmail } from "@/lib/email/brevo";

export const runtime = "nodejs";

export async function GET(request: Request) {
  // Prevent Preview from polling/settling provider payments against production data.
  if (process.env.VERCEL_ENV === "preview") {
    return NextResponse.json({ error: "Payment status checks are disabled in Preview." }, { status: 403 });
  }
  try {
    const { profile } = await requireAcademyUser(["student", "instructor", "institution_owner", "institution_staff"]);
    const reference = new URL(request.url).searchParams.get("reference")?.trim() || "";
    if (!/^[A-Za-z0-9_-]{4,100}$/.test(reference)) {
      return NextResponse.json({ error: "A valid payment reference is required." }, { status: 400 });
    }

    const db = createSupabaseAdminClient();
    const { data: payment, error: paymentError } = await db.from("payment_transactions")
      .select("id,status,amount_kes,currency,provider_checkout_id,order_type,payer_id")
      .eq("provider", "xdigitex")
      .eq("provider_checkout_id", reference)
      .eq("payer_id", profile.id)
      .maybeSingle();
    if (paymentError) return NextResponse.json({ error: "Payment status could not be checked." }, { status: 503 });
    if (!payment) return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
    if (payment.status === "succeeded" || payment.status === "failed" || payment.status === "cancelled") {
      return NextResponse.json({ status: payment.status, orderType: payment.order_type });
    }

    let providerStatus;
    try {
      providerStatus = await getXdigitexPaymentStatus(reference);
    } catch {
      return NextResponse.json({ error: "The provider status service is temporarily unavailable." }, { status: 503 });
    }

    const providerAmount = Number(providerStatus.amount);
    const expectedAmount = Number(payment.amount_kes);
    if (providerStatus.reference !== reference ||
        providerStatus.currency?.toUpperCase() !== payment.currency.toUpperCase() ||
        payment.currency !== "KES" ||
        !Number.isFinite(providerAmount) ||
        Math.round(providerAmount * 100) !== Math.round(expectedAmount * 100)) {
      console.warn("Xdigitex status polling rejected due to transaction mismatch", { reference, paymentId: payment.id });
      return NextResponse.json({ status: "reconciliation_required" }, { status: 202 });
    }

    if (providerStatus.status === "pending" || providerStatus.status === "processing") {
      return NextResponse.json({ status: providerStatus.status, reference });
    }

    const settlementArgs = {
      p_checkout_request_id: reference,
      p_result_code: providerStatus.status === "completed" ? 0 : 1,
      p_result_desc: `Authenticated Xdigitex status: ${providerStatus.status}`,
      p_amount: providerAmount,
      p_receipt: reference,
      p_phone: null,
      p_payload: providerStatus,
    };
    const { data: settlement, error: settlementError } =
      payment.order_type === "digital_product" || payment.order_type === "verification_plus"
        ? await db.rpc("process_xdigitex_extended_payment", {
            p_checkout_request_id: reference,
            p_result_code: settlementArgs.p_result_code,
            p_result_desc: settlementArgs.p_result_desc,
            p_amount: providerAmount,
            p_receipt: reference,
            p_payload: providerStatus,
          })
        : await db.rpc("process_xdigitex_payment", settlementArgs);
    if (settlementError) {
      console.error("Xdigitex status-poll settlement failed", { reference, code: settlementError.code ?? null });
      return NextResponse.json({ error: "Payment is verified but fulfilment needs retry or reconciliation." }, { status: 503 });
    }

    const status = typeof settlement?.status === "string" ? settlement.status : "unknown";
    if (!["succeeded", "duplicate", "failed", "cancelled", "ignored"].includes(status)) {
      return NextResponse.json({ status: "reconciliation_required", reason: settlement?.reason || status }, { status: 202 });
    }
    if (status === "succeeded") {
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
      status,
      paymentId: settlement?.payment_id ?? payment.id,
      orderType: settlement?.order_type ?? payment.order_type,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 401;
    return NextResponse.json({ error: status === 403 ? "This account cannot view student payment status." : "Your session could not be verified." }, { status });
  }
}

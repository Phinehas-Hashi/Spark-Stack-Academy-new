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
    if (blocked) return NextResponse.json({ error: blocked.message, maintenance: blocked }, { status: 503, headers: { "Retry-After": "60" } });

    const body = await request.json() as { productId?: string; phone?: string; idempotencyKey?: string };
    const productId = String(body.productId ?? "");
    const idempotencyKey = String(body.idempotencyKey ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(productId) || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
      return NextResponse.json({ error: "Invalid digital product checkout." }, { status: 400 });
    }
    let phone: string;
    try { phone = normalizeKenyanPhone(String(body.phone ?? "")); }
    catch { return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number, e.g. 0712345678." }, { status: 400 }); }

    const db = createSupabaseAdminClient();
    const { data: product, error: productError } = await db.from("digital_products")
      .select("id,title,slug,price_kes,currency,status")
      .eq("id", productId).eq("status", "published").maybeSingle();
    if (productError) return NextResponse.json({ error: "Product availability could not be checked." }, { status: 503 });
    if (!product) return NextResponse.json({ error: "This digital product is not available for purchase." }, { status: 404 });
    const amountKes = Number(product.price_kes);
    if (product.currency !== "KES" || !Number.isSafeInteger(amountKes) || amountKes < 1) {
      return NextResponse.json({ error: "This resource is free or does not have a valid KSh price. Use the free claim option where available." }, { status: 409 });
    }

    const { data: existingPurchase, error: purchaseError } = await db.from("digital_product_purchases")
      .select("id,status").eq("student_id", profile.id).eq("product_id", product.id).maybeSingle();
    if (purchaseError) return NextResponse.json({ error: "Your purchase history could not be checked." }, { status: 503 });
    if (existingPurchase?.status === "granted") return NextResponse.json({ error: "You already own this resource. Open your digital library to download it." }, { status: 409 });
    if (existingPurchase) return NextResponse.json({ error: "A previous purchase or access record exists for this resource. Contact Academy support before making another payment." }, { status: 409 });

    const { data: openAttempt, error: openAttemptError } = await db.from("payment_transactions")
      .select("id,status,provider_checkout_id")
      .eq("payer_id", profile.id)
      .eq("order_type", "digital_product")
      .contains("metadata", { digital_product_id: product.id })
      .in("status", ["initiated", "pending"])
      .maybeSingle();
    if (openAttemptError) return NextResponse.json({ error: "An existing checkout could not be checked." }, { status: 503 });
    if (openAttempt) {
      if (openAttempt.provider_checkout_id) {
        return NextResponse.json({ status: openAttempt.status, checkoutRequestId: openAttempt.provider_checkout_id, reused: true });
      }
      return NextResponse.json({ error: "A checkout request for this resource is already being prepared. Wait briefly and check your payment history before trying again." }, { status: 409 });
    }

    const { data: stream, error: streamError } = await db.from("commercial_revenue_streams")
      .select("status,enabled").eq("stream_key", "digital_learning_marketplace").maybeSingle();
    if (streamError) return NextResponse.json({ error: "Digital product sales availability could not be checked." }, { status: 503 });
    if (!stream || stream.status !== "active" || stream.enabled !== true) {
      return NextResponse.json({ error: "Digital product checkout has not been activated by the Founder yet." }, { status: 503 });
    }

    const { data: providerSettings, error: settingsError } = await db.from("commercial_settings")
      .select("value").eq("setting_key", "payment_providers").maybeSingle();
    if (settingsError) return NextResponse.json({ error: "Payment configuration could not be checked." }, { status: 503 });
    const providerConfig = (providerSettings?.value as { mpesa?: { enabled?: boolean; environment?: string; production_enabled?: boolean } } | null)?.mpesa;
    const environment = process.env.MPESA_ENVIRONMENT || "sandbox";
    if (!providerConfig?.enabled || providerConfig.environment !== environment ||
        (environment === "production" && providerConfig.production_enabled !== true)) {
      return NextResponse.json({ error: "M-Pesa checkout is not enabled for this environment." }, { status: 503 });
    }

    const { data: prior, error: priorError } = await db.from("payment_transactions")
      .select("id,status,provider_checkout_id").eq("idempotency_key", idempotencyKey)
      .eq("payer_id", profile.id).maybeSingle();
    if (priorError) return NextResponse.json({ error: "Could not verify this checkout attempt." }, { status: 503 });
    if (prior) {
      if (prior.provider_checkout_id) return NextResponse.json({ status: prior.status, checkoutRequestId: prior.provider_checkout_id, reused: true });
      return NextResponse.json({ error: "This checkout attempt has already been used. Start a new attempt." }, { status: 409 });
    }

    const { data: payment, error: paymentError } = await db.from("payment_transactions").insert({
      payer_id: profile.id, provider: "mpesa",
      amount_kes: amountKes, amount_original: amountKes, currency: "KES", exchange_rate_kes: 1,
      order_type: "digital_product", revenue_stream_key: "digital_learning_marketplace",
      idempotency_key: idempotencyKey, status: "initiated",
      metadata: {
        phone_number: phone,
        digital_product_id: product.id,
        digital_product_slug: product.slug,
        digital_product_title: product.title,
        digital_product_price_kes: amountKes,
      },
    }).select("id").single();
    if (paymentError || !payment) return NextResponse.json({ error: "Could not create a payment attempt. Refresh and try again." }, { status: 409 });

    try {
      const providerResponse = await initiateMpesaStk({
        phone, amountKes, accountReference: "SSAD" + payment.id.slice(0, 7),
      });
      const { error: updateError } = await db.from("payment_transactions").update({
        status: "pending",
        provider_checkout_id: providerResponse.CheckoutRequestID,
        provider_payment_id: providerResponse.MerchantRequestID || null,
        provider_payload: providerResponse,
        updated_at: new Date().toISOString(),
      }).eq("id", payment.id);
      if (updateError) throw new Error("PAYMENT_REFERENCE_SAVE_FAILED");
      await db.rpc("replay_mpesa_callback_inbox", { p_checkout_request_id: providerResponse.CheckoutRequestID });
      return NextResponse.json({
        status: "pending",
        checkoutRequestId: providerResponse.CheckoutRequestID,
        message: providerResponse.CustomerMessage || "Check your phone and enter your M-Pesa PIN to approve the payment.",
      });
    } catch (error) {
      if (error instanceof Error && (error.message === "PAYMENT_REFERENCE_SAVE_FAILED" || error.message === "MPESA_SUBMISSION_UNKNOWN")) {
        await db.from("payment_transactions").update({ failure_code: error.message, updated_at: new Date().toISOString() }).eq("id", payment.id);
        return NextResponse.json({ error: "Safaricom's response could not be confirmed or saved. This attempt is held for reconciliation; do not start another payment." }, { status: 503 });
      }
      await db.from("payment_transactions").update({
        status: "failed", failure_code: "MPESA_REQUEST_FAILED", updated_at: new Date().toISOString(),
      }).eq("id", payment.id);
      return NextResponse.json({ error: "M-Pesa could not start the payment prompt. Check the number and try again." }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: "Your session could not be verified. Sign in again." }, { status: 401 });
  }
}

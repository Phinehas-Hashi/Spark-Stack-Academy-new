import { NextResponse } from "next/server";
import { XDIGITEX_CENTRAL_PAYLINK_ONLY } from "@/lib/payments/xdigitex-paylink";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { persistMpesaStkAcceptance } from "@/lib/payments/submit-stk-checkout";
import { initiateMpesaStk, normalizeKenyanPhone } from "@/lib/payments/mpesa";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (XDIGITEX_CENTRAL_PAYLINK_ONLY) {
    return NextResponse.json({ error: "Academy payments now use the central XDigi Pay Link. Return to the purchase page to continue checkout." }, { status: 410 });
  }

  try {
    const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
    const blocked = await getMaintenanceBlock(profile, "payments", "critical_write");
    if (blocked) return NextResponse.json({ error: blocked.message }, { status: 503 });
    const body = await request.json() as { invoiceId?: string; phone?: string; idempotencyKey?: string };
    const invoiceId = String(body.invoiceId || "");
    const key = String(body.idempotencyKey || "");
    if (!/^[0-9a-f-]{36}$/i.test(invoiceId) || !/^[0-9a-f-]{36}$/i.test(key)) {
      return NextResponse.json({ error: "Invalid institution subscription checkout." }, { status: 400 });
    }
    let phone: string;
    try { phone = normalizeKenyanPhone(String(body.phone || "")); }
    catch { return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number." }, { status: 400 }); }

    const db = createSupabaseAdminClient();
    const [{ data: invoice, error: invoiceError }, { data: stream, error: streamError }, { data: providerSetting }, { data: prior }] = await Promise.all([
      db.from("institution_invoices").select("id,institution_id,invoice_number,status,total_kes,period_start,period_end").eq("id", invoiceId).maybeSingle(),
      db.from("commercial_revenue_streams").select("status,enabled").eq("stream_key", "institution_subscriptions").maybeSingle(),
      db.from("commercial_settings").select("value").eq("setting_key", "payment_providers").maybeSingle(),
      db.from("payment_transactions").select("id,status,provider_checkout_id").eq("payer_id", profile.id).eq("idempotency_key", key).maybeSingle(),
    ]);
    if (invoiceError || streamError) throw invoiceError || streamError;
    if (!invoice) return NextResponse.json({ error: "Institution invoice not found." }, { status: 404 });
    const { data: member, error: memberError } = await db.from("institution_members").select("institution_id,member_role")
      .eq("profile_id", profile.id).eq("institution_id", invoice.institution_id).eq("status", "active")
      .in("member_role", ["owner", "admin"]).maybeSingle();
    if (memberError) throw memberError;
    if (!member) return NextResponse.json({ error: "You do not have billing authority for this institution invoice." }, { status: 403 });
    if (!["issued", "overdue", "partially_paid"].includes(invoice.status)) {
      return NextResponse.json({ error: "This institution invoice is not payable." }, { status: 409 });
    }
    if (!stream || stream.status !== "active" || !stream.enabled) {
      return NextResponse.json({ error: "Institution subscription payments have not been activated by the Founder." }, { status: 503 });
    }
    const provider = (providerSetting?.value as { mpesa?: { enabled?: boolean; environment?: string; production_enabled?: boolean } } | null)?.mpesa;
    const environment = process.env.MPESA_ENVIRONMENT || "sandbox";
    if (!provider?.enabled || provider.environment !== environment || (environment === "production" && provider.production_enabled !== true)) {
      return NextResponse.json({ error: "M-Pesa is not enabled for this environment." }, { status: 503 });
    }
    const [{ data: paidRows, error: paidError }, { data: subscriptionLine, error: lineError }] = await Promise.all([
      db.from("institution_billing_payments").select("amount_kes").eq("invoice_id", invoice.id).eq("status", "succeeded"),
      db.from("institution_invoice_items").select("price_key,price_amount_snapshot_kes").eq("invoice_id", invoice.id).in("price_key", ["institution_monthly_subscription", "institution_annual_subscription"]).limit(1).maybeSingle(),
    ]);
    if (paidError || lineError) throw paidError || lineError;
    if (!subscriptionLine?.price_key) return NextResponse.json({ error: "This invoice does not contain an approved institution subscription line." }, { status: 409 });
    const alreadyPaid = (paidRows || []).reduce((sum, row) => sum + Number(row.amount_kes), 0);
    const amount = Math.round((Number(invoice.total_kes) - alreadyPaid) * 100) / 100;
    if (amount <= 0) return NextResponse.json({ error: "This invoice has no outstanding balance." }, { status: 409 });
    if (prior) {
      if (prior.provider_checkout_id) return NextResponse.json({ status: prior.status, checkoutRequestId: prior.provider_checkout_id, reused: true });
      return NextResponse.json({ error: "This checkout key has already been used." }, { status: 409 });
    }
    const { data: openAttempts, error: openError } = await db.from("payment_transactions").select("id,status,provider_checkout_id")
      .eq("payer_id", profile.id).eq("order_type", "subscription").contains("metadata", { invoice_id: invoice.id })
      .in("status", ["initiated", "pending"]).order("created_at", { ascending: false }).limit(2);
    if (openError) return NextResponse.json({ error: "An earlier invoice payment could not be checked. Do not start another payment." }, { status: 503 });
    if (openAttempts?.length) {
      if (openAttempts.length === 1 && openAttempts[0].provider_checkout_id) return NextResponse.json({ status: openAttempts[0].status, checkoutRequestId: openAttempts[0].provider_checkout_id, reused: true });
      return NextResponse.json({ error: "An institution invoice payment is already unresolved. Reconcile it before trying again." }, { status: 409 });
    }
    const { data: payment, error: paymentError } = await db.from("payment_transactions").insert({
      payer_id: profile.id, institution_id: invoice.institution_id, provider: "mpesa",
      amount_kes: amount, amount_original: amount, currency: "KES", exchange_rate_kes: 1,
      order_type: "subscription", revenue_stream_key: "institution_subscriptions",
      idempotency_key: key, status: "initiated",
      metadata: { phone_number: phone, invoice_id: invoice.id, invoice_number: invoice.invoice_number, institution_id: invoice.institution_id, price_key: subscriptionLine.price_key, price_amount_snapshot_kes: subscriptionLine.price_amount_snapshot_kes },
    }).select("id").single();
    if (paymentError || !payment) return NextResponse.json({ error: "Could not create institution subscription payment." }, { status: 409 });
    try {
      const result = await initiateMpesaStk({ phone, amountKes: amount, accountReference: "SSA" + payment.id.slice(0, 8) });
      await persistMpesaStkAcceptance({ db, paymentId: payment.id, response: result });
      return NextResponse.json({ status: "pending", checkoutRequestId: result.CheckoutRequestID, message: result.CustomerMessage || "Approve the M-Pesa prompt on your phone." });
    } catch (error) {
      if (error instanceof Error && (error.message === "PAYMENT_REFERENCE_SAVE_FAILED" || error.message === "MPESA_SUBMISSION_UNKNOWN")) {
        await db.from("payment_transactions").update({ failure_code: error.message, updated_at: new Date().toISOString() }).eq("id", payment.id);
        return NextResponse.json({ error: "Safaricom's response could not be confirmed or saved. This attempt is held for reconciliation; do not start another payment." }, { status: 503 });
      }
      await db.from("payment_transactions").update({ status: "failed", failure_code: "MPESA_REQUEST_FAILED", updated_at: new Date().toISOString() }).eq("id", payment.id);
      return NextResponse.json({ error: "M-Pesa could not start this institution payment." }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: "Your institution session could not be verified." }, { status: 401 });
  }
}

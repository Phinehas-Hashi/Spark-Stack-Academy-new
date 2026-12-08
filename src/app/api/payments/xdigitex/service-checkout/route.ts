import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
import { getXdigitexCentralPaylink } from "@/lib/payments/xdigitex-paylink";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ServiceOrder = "assessment" | "certificate" | "certificate_replacement" | "subscription" | "digital_product" | "verification_plus";
type Body = { orderType?: ServiceOrder; itemId?: string; planKey?: "monthly" | "annual"; institutionId?: string; idempotencyKey?: string };
const UUID = /^[0-9a-f-]{36}$/i;

function validAmount(value: unknown) {
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= 1 ? amount : null;
}

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV === "preview") {
    return NextResponse.json({ error: "Payment initiation is disabled in Preview." }, { status: 403 });
  }
  try {
    const { profile } = await requireAcademyUser(["student", "instructor", "institution_owner", "institution_staff"]);
    const blocked = await getMaintenanceBlock(profile, "payments", "critical_write");
    if (blocked) return NextResponse.json({ error: blocked.message, maintenance: blocked }, { status: 503, headers: { "Retry-After": "60" } });

    let body: Body;
    try { body = await request.json() as Body; } catch { return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 }); }
    const orderType = body.orderType;
    const key = String(body.idempotencyKey || "");
    const itemId = String(body.itemId || "");
    if (!orderType || !["assessment", "certificate", "certificate_replacement", "subscription", "digital_product", "verification_plus"].includes(orderType) || !UUID.test(key)) {
      return NextResponse.json({ error: "Choose a supported Academy service." }, { status: 400 });
    }
    if (orderType !== "verification_plus" && !UUID.test(itemId)) {
      return NextResponse.json({ error: "A valid order reference is required." }, { status: 400 });
    }

    const db = createSupabaseAdminClient();
    const [{ data: settings, error: settingsError }, { data: prior, error: priorError }] = await Promise.all([
      db.from("commercial_settings").select("value").eq("setting_key", "payment_providers").maybeSingle(),
      db.from("payment_transactions").select("id,status,provider,provider_checkout_id,provider_payload,amount_kes,metadata").eq("payer_id", profile.id).eq("idempotency_key", key).maybeSingle(),
    ]);
    if (settingsError || priorError) return NextResponse.json({ error: "Payment configuration could not be checked." }, { status: 503 });
    const provider = (settings?.value as { xdigitex?: { enabled?: boolean; gateways?: string[] } } | null)?.xdigitex;
    if (provider?.enabled !== true || !Array.isArray(provider.gateways) || provider.gateways.length === 0) return NextResponse.json({ error: "This Xdigitex payment method is not enabled by the Founder." }, { status: 503 });
    if (process.env.XDIGITEX_KYC_APPROVED !== "true") return NextResponse.json({ error: "Xdigitex merchant activation is not complete." }, { status: 503 });
    if (prior) {
      if (prior.provider === "xdigitex" && !prior.provider_checkout_id && ["initiated","pending"].includes(prior.status) &&
          (prior.metadata as {payment_method?:string}|null)?.payment_method === "xdigitex_central_paylink") {
        const { data: claim, error: claimReadError } = await db.from("xdigitex_paylink_claims")
          .select("status").eq("payment_transaction_id",prior.id).maybeSingle();
        if (claimReadError || !claim) return NextResponse.json({ error: "The payment reconciliation record could not be checked." }, { status: 503 });
        if (claim.status !== "awaiting_payment") return NextResponse.json({
          status: prior.status, paymentId: prior.id, amountKes: Number(prior.amount_kes),
          claimStatus: claim.status, message: "This order already has a payment proof claim. Do not pay again; check its status in your Academy payment history.",
        });
        return NextResponse.json({ status: prior.status, paymentId: prior.id, amountKes: Number(prior.amount_kes), paymentUrl: getXdigitexCentralPaylink(), reused: true });
      }
      if (prior.provider === "xdigitex" && prior.provider_checkout_id) {
        const payload = prior.provider_payload as { redirect_url?: string } | null;
        return NextResponse.json({ status: prior.status, reference: prior.provider_checkout_id,
          ...(typeof payload?.redirect_url === "string" ? { redirectUrl: payload.redirect_url } : {}), reused: true });
      }
      return NextResponse.json({ error: "This checkout key has already been used." }, { status: 409 });
    }

    let amountKes = 0;
    let streamKey = "";
    let metadata: Record<string, unknown> = { payment_method: "xdigitex_central_paylink" };
    let courseId: string | null = null;
    let institutionId: string | null = null;
    let subscriptionInsert: Record<string, unknown> | null = null;
    let openFilter: Record<string, unknown> = {};

    if (orderType === "assessment") {
      if (profile.role !== "student") return NextResponse.json({ error: "Student access is required for paid assessments." }, { status: 403 });
      const { data: quiz, error } = await db.from("quizzes").select("id,title,course_id,is_paid,pricing_key,status").eq("id", itemId).eq("status", "published").maybeSingle();
      if (error || !quiz || !quiz.is_paid || !quiz.pricing_key) return NextResponse.json({ error: "This assessment is not configured for paid access." }, { status: 409 });
      const [{ data: enrollment }, { data: price }] = await Promise.all([
        db.from("enrollments").select("id").eq("student_id", profile.id).eq("course_id", quiz.course_id).in("status", ["active", "completed"]).maybeSingle(),
        db.from("commercial_price_catalogue").select("amount_kes,status,approved_at").eq("price_key", quiz.pricing_key).maybeSingle(),
      ]);
      if (!enrollment) return NextResponse.json({ error: "An active course enrolment is required." }, { status: 403 });
      if (!price || price.status !== "approved") return NextResponse.json({ error: "The Founder has not approved a price for this assessment." }, { status: 409 });
      amountKes = Number(price.amount_kes); streamKey = "assessments_examinations";
      metadata = { ...metadata, quiz_id: quiz.id, price_key: quiz.pricing_key, price_amount_kes: amountKes, price_approved_at: price.approved_at };
      openFilter = { quiz_id: quiz.id };
    } else if (orderType === "certificate") {
      if (profile.role !== "student") return NextResponse.json({ error: "Student access is required for certificate checkout." }, { status: 403 });
      const [{ data: enrollment }, { data: price }, { data: certificate }] = await Promise.all([
        db.from("enrollments").select("id,course_id").eq("id", itemId).eq("student_id", profile.id).eq("status", "completed").maybeSingle(),
        db.from("commercial_price_catalogue").select("amount_kes,status,approved_at").eq("price_key", "certificate_completion").maybeSingle(),
        db.from("certificates").select("id").eq("enrollment_id", itemId).maybeSingle(),
      ]);
      if (!enrollment) return NextResponse.json({ error: "A completed course is required before certificate purchase." }, { status: 403 });
      if (certificate) return NextResponse.json({ error: "A certificate has already been issued for this course." }, { status: 409 });
      if (!price || price.status !== "approved") return NextResponse.json({ error: "The Founder has not approved a certificate price." }, { status: 409 });
      amountKes = Number(price.amount_kes); streamKey = "certificates_verification"; courseId = enrollment.course_id;
      metadata = { ...metadata, enrollment_id: enrollment.id, price_key: "certificate_completion", price_amount_kes: amountKes, price_approved_at: price.approved_at };
      openFilter = { enrollment_id: enrollment.id };
    } else if (orderType === "certificate_replacement") {
      if (profile.role !== "student") return NextResponse.json({ error: "Student access is required for certificate replacement." }, { status: 403 });
      const [{ data: replacement }, { data: price }] = await Promise.all([
        db.from("certificate_replacement_requests").select("id,certificate_id,status").eq("id", itemId).eq("student_id", profile.id).maybeSingle(),
        db.from("commercial_price_catalogue").select("amount_kes,status,approved_at").eq("price_key", "certificate_replacement").maybeSingle(),
      ]);
      if (!replacement || replacement.status !== "requested") return NextResponse.json({ error: "Replacement request is unavailable." }, { status: 404 });
      const { data: certificate } = await db.from("certificates").select("course_id").eq("id", replacement.certificate_id).eq("student_id", profile.id).eq("status", "active").maybeSingle();
      if (!certificate) return NextResponse.json({ error: "The original certificate is no longer active." }, { status: 409 });
      if (!price || price.status !== "approved") return NextResponse.json({ error: "The Founder has not approved a replacement price." }, { status: 409 });
      amountKes = Number(price.amount_kes); streamKey = "certificates_verification"; courseId = certificate.course_id;
      metadata = { ...metadata, replacement_request_id: replacement.id, price_key: "certificate_replacement", price_amount_kes: amountKes, price_approved_at: price.approved_at };
      openFilter = { replacement_request_id: replacement.id };
    } else if (orderType === "subscription") {
      if (!["institution_owner", "institution_staff"].includes(profile.role)) return NextResponse.json({ error: "Institution billing access is required." }, { status: 403 });
      const { data: invoice, error } = await db.from("institution_invoices").select("id,institution_id,invoice_number,status,total_kes,currency,period_start,period_end").eq("id", itemId).maybeSingle();
      if (error || !invoice) return NextResponse.json({ error: "Institution invoice not found." }, { status: 404 });
      const [{ data: member }, { data: paidRows }, { data: line }] = await Promise.all([
        db.from("institution_members").select("institution_id,member_role").eq("profile_id", profile.id).eq("institution_id", invoice.institution_id).eq("status", "active").in("member_role", ["owner", "admin"]).maybeSingle(),
        db.from("institution_billing_payments").select("amount_kes").eq("invoice_id", invoice.id).eq("status", "succeeded"),
        db.from("institution_invoice_items").select("price_key,price_amount_snapshot_kes").eq("invoice_id", invoice.id).in("price_key", ["institution_monthly_subscription", "institution_annual_subscription"]).limit(1).maybeSingle(),
      ]);
      if (!member) return NextResponse.json({ error: "You do not have billing authority for this invoice." }, { status: 403 });
      if (!["issued", "overdue", "partially_paid"].includes(invoice.status) || invoice.currency !== "KES" || !line?.price_key) return NextResponse.json({ error: "This invoice is not payable or has no subscription line." }, { status: 409 });
      const paid = (paidRows || []).reduce((sum, row) => sum + Number(row.amount_kes), 0);
      amountKes = Math.round((Number(invoice.total_kes) - paid) * 100) / 100;
      if (!Number.isFinite(amountKes) || amountKes <= 0) return NextResponse.json({ error: "This invoice has no outstanding balance." }, { status: 409 });
      streamKey = "institution_subscriptions"; institutionId = invoice.institution_id;
      metadata = { ...metadata, invoice_id: invoice.id, invoice_number: invoice.invoice_number, institution_id: invoice.institution_id, price_key: line.price_key, price_amount_snapshot_kes: line.price_amount_snapshot_kes };
      openFilter = { invoice_id: invoice.id };
    } else if (orderType === "digital_product") {
      if (profile.role !== "student") return NextResponse.json({ error: "Student access is required for digital product purchases." }, { status: 403 });
      const { data: product, error } = await db.from("digital_products").select("id,title,slug,price_kes,currency,status").eq("id", itemId).eq("status", "published").maybeSingle();
      if (error || !product) return NextResponse.json({ error: "This digital product is not available for purchase." }, { status: 404 });
      if (product.currency !== "KES") return NextResponse.json({ error: "XDigi checkout currently supports KSh-priced digital products only." }, { status: 409 });
      const { data: purchase } = await db.from("digital_product_purchases").select("id,status").eq("student_id", profile.id).eq("product_id", product.id).maybeSingle();
      if (purchase?.status === "granted") return NextResponse.json({ error: "You already own this resource." }, { status: 409 });
      if (purchase) return NextResponse.json({ error: "An existing purchase record requires support review before another payment." }, { status: 409 });
      amountKes = Number(product.price_kes); streamKey = "digital_learning_marketplace";
      metadata = { ...metadata, digital_product_id: product.id, digital_product_slug: product.slug, digital_product_title: product.title, digital_product_price_kes: amountKes };
      openFilter = { digital_product_id: product.id };
    } else {
      if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
      if (!["student", "instructor", "institution_owner"].includes(profile.role)) return NextResponse.json({ error: "This account is not eligible for Verified Plus." }, { status: 403 });
      const planKey = body.planKey;
      if (planKey !== "monthly" && planKey !== "annual") return NextResponse.json({ error: "Select a valid Verified Plus plan." }, { status: 400 });
      const subjectType = profile.role === "institution_owner" ? "institution" : "profile";
      let subjectInstitutionId: string | null = null;
      if (subjectType === "institution") {
        subjectInstitutionId = String(body.institutionId || "");
        if (!UUID.test(subjectInstitutionId)) return NextResponse.json({ error: "Select a valid institution workspace." }, { status: 400 });
        const { data: institution } = await db.from("institutions").select("id,created_by").eq("id", subjectInstitutionId).maybeSingle();
        const { data: member } = await db.from("institution_members").select("member_role,status").eq("institution_id", subjectInstitutionId).eq("profile_id", profile.id).maybeSingle();
        if (!institution || (institution.created_by !== profile.id && !(member?.member_role === "owner" && member.status === "active"))) return NextResponse.json({ error: "Only an active institution owner can purchase institution Verified Plus." }, { status: 403 });
      }
      const subjectFilter = subjectType === "profile" ? { subject_profile_id: profile.id } : { subject_institution_id: subjectInstitutionId };
      const { data: basic } = await db.from("verification_records").select("status,expires_at,internally_assigned").match(subjectFilter).maybeSingle();
      if (!basic || basic.status !== "verified" || basic.internally_assigned || !basic.expires_at || Date.parse(basic.expires_at) <= Date.now()) return NextResponse.json({ error: "Verified Plus requires active Basic Verified approval." }, { status: 409 });
      const { data: plan } = await db.from("verification_plus_plans").select("plan_key,amount_kes,currency,billing_interval,enabled,benefits").eq("plan_key", planKey).maybeSingle();
      if (!plan || !plan.enabled || plan.currency !== "KES") return NextResponse.json({ error: "This Verified Plus plan is not currently available." }, { status: 503 });
      const { data: existingPending } = await db.from("verification_plus_subscriptions")
        .select("id,payment_transaction_id").match(subjectFilter).eq("status", "pending").maybeSingle();
      if (existingPending) {
        const { data: pendingPayment } = await db.from("payment_transactions")
          .select("id,status,provider,provider_checkout_id,metadata,amount_kes")
          .eq("id", existingPending.payment_transaction_id).maybeSingle();
        if (pendingPayment?.provider === "xdigitex" && !pendingPayment.provider_checkout_id &&
            ["initiated","pending"].includes(pendingPayment.status) &&
            (pendingPayment.metadata as {payment_method?:string}|null)?.payment_method === "xdigitex_central_paylink") {
          const { data: claim, error: claimReadError } = await db.from("xdigitex_paylink_claims")
            .select("status").eq("payment_transaction_id",pendingPayment.id).maybeSingle();
          if (claimReadError || !claim) return NextResponse.json({ error: "The payment reconciliation record could not be checked." }, { status: 503 });
          if (claim.status !== "awaiting_payment") return NextResponse.json({
            status: pendingPayment.status, paymentId: pendingPayment.id, amountKes: Number(pendingPayment.amount_kes),
            claimStatus: claim.status, message: "This Verified Plus order already has a payment proof claim. Do not pay again; check its status in your Academy payment history.",
          });
          return NextResponse.json({ status: pendingPayment.status, paymentId: pendingPayment.id,
            amountKes: Number(pendingPayment.amount_kes), paymentUrl: getXdigitexCentralPaylink(), reused: true });
        }
        return NextResponse.json({ error: "A Verified Plus checkout is already pending for this identity. Reconcile it before starting another payment." }, { status: 409 });
      }
      amountKes = Number(plan.amount_kes); streamKey = "spark_verified_plus";
      institutionId = subjectInstitutionId;
      metadata = { ...metadata, plan_key: planKey, subject_type: subjectType, subject_profile_id: subjectType === "profile" ? profile.id : null, subject_institution_id: subjectInstitutionId, plan_amount_kes: amountKes, billing_interval: plan.billing_interval };
      subscriptionInsert = { subject_type: subjectType, subject_profile_id: subjectType === "profile" ? profile.id : null, subject_institution_id: subjectInstitutionId, plan_key: planKey, status: "pending", amount_kes: amountKes, currency: "KES", benefits_snapshot: plan.benefits ?? [] };
      openFilter = subjectFilter;
    }

    const { data: stream, error: streamError } = await db.from("commercial_revenue_streams").select("status,enabled").eq("stream_key", streamKey).maybeSingle();
    if (streamError || !stream || stream.status !== "active" || stream.enabled !== true) return NextResponse.json({ error: "This Academy payment service is not currently available." }, { status: 503 });
    const amount = validAmount(amountKes);
    if (!amount) return NextResponse.json({ error: "This order does not have a valid whole-number KSh price." }, { status: 409 });
    if (orderType === "subscription" && Math.round(amountKes * 100) !== amountKes * 100) return NextResponse.json({ error: "Institution invoice balance must be settled in whole KSh amounts." }, { status: 409 });

    const openQuery = db.from("payment_transactions").select("id,status,provider_checkout_id,metadata")
      .eq("payer_id", profile.id).eq("provider", "xdigitex").eq("order_type", orderType)
      .in("status", ["initiated", "pending"]).contains("metadata", openFilter);
    const { data: openAttempts, error: openError } = await openQuery.order("created_at", { ascending: false }).limit(2);
    if (openError) return NextResponse.json({ error: "An earlier payment attempt could not be checked. Do not start another payment." }, { status: 503 });
    if (openAttempts?.length) {
      if (openAttempts.length === 1 && !openAttempts[0].provider_checkout_id &&
          (openAttempts[0].metadata as {payment_method?:string}|null)?.payment_method === "xdigitex_central_paylink") {
        const { data: claim, error: claimReadError } = await db.from("xdigitex_paylink_claims")
          .select("status").eq("payment_transaction_id",openAttempts[0].id).maybeSingle();
        if (claimReadError || !claim) return NextResponse.json({ error: "The payment reconciliation record could not be checked." }, { status: 503 });
        if (claim.status !== "awaiting_payment") return NextResponse.json({
          status: "pending", paymentId: openAttempts[0].id, amountKes: amount,
          claimStatus: claim.status, message: "This order already has a payment proof claim. Do not pay again; check its status in your Academy payment history.",
        });
        const paymentUrl = getXdigitexCentralPaylink();
        return NextResponse.json({ status: "pending", paymentId: openAttempts[0].id, paymentUrl, amountKes: amount, reused: true });
      }
      return NextResponse.json({ error: "A payment for this order is already awaiting reconciliation. Contact support before trying again." }, { status: 409 });
    }

    const { data: payment, error: paymentError } = await db.from("payment_transactions").insert({
      payer_id: profile.id, provider: "xdigitex", amount_kes: amount, amount_original: amount,
      currency: "KES", exchange_rate_kes: 1, order_type: orderType, revenue_stream_key: streamKey,
      idempotency_key: key, status: "initiated", metadata,
      ...(courseId ? { course_id: courseId } : {}),
      ...(institutionId ? { institution_id: institutionId } : {}),
    }).select("id").single();
    if (paymentError || !payment) return NextResponse.json({ error: "Could not create a payment attempt." }, { status: 409 });

    if (subscriptionInsert) {
      const { error } = await db.from("verification_plus_subscriptions").insert({ ...subscriptionInsert, payment_transaction_id: payment.id });
      if (error) {
        await db.from("payment_transactions").update({ status: "failed", failure_code: "VERIFIED_PLUS_SUBSCRIPTION_CREATE_FAILED" }).eq("id", payment.id);
        return NextResponse.json({ error: "The Verified Plus subscription could not be prepared." }, { status: 409 });
      }
    }

    const paymentUrl = getXdigitexCentralPaylink();
    const { error: claimError } = await db.from("xdigitex_paylink_claims").insert({
      payment_transaction_id: payment.id, payer_id: profile.id, status: "awaiting_payment",
    });
    if (claimError) {
      await db.from("payment_transactions").update({ status: "failed", failure_code: "XDIGITEX_PAYLINK_CLAIM_CREATE_FAILED" }).eq("id", payment.id);
      if (orderType === "verification_plus") {
        await db.from("verification_plus_subscriptions").update({ status: "failed", updated_at: new Date().toISOString() }).eq("payment_transaction_id", payment.id);
      }
      return NextResponse.json({ error: "The payment record was created but its reconciliation record could not be prepared. Contact support before paying." }, { status: 503 });
    }
    const { error: persistError } = await db.from("payment_transactions").update({
      status: "pending",
      provider_payload: { checkout_mode: "central_paylink", payment_url: paymentUrl },
      updated_at: new Date().toISOString(),
    }).eq("id", payment.id);
    if (persistError) return NextResponse.json({ error: "The payment record is awaiting reconciliation. Contact support before paying." }, { status: 503 });
    return NextResponse.json({
      status: "pending", paymentId: payment.id, amountKes: amount, paymentUrl,
      message: "Open the central XDigi checkout, enter the exact Academy amount, choose your payment method, then return here to submit the transaction ID and emailed receipt. Access remains locked until verification.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 401;
    return NextResponse.json({ error: status === 403 ? "This account cannot use this Academy checkout." : "Your session could not be verified. Sign in again." }, { status });
  }
}

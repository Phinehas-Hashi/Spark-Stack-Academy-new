import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { initiateXdigitexPayment, type XdigitexGateway } from "@/lib/payments/xdigitex";
import { replayWaitingXdigitexWebhooks } from "@/lib/payments/xdigitex-webhook-replay";

export const runtime = "nodejs";

type CheckoutBody = {
  orderType?: "course" | "membership";
  courseId?: string;
  planKey?: "premium_monthly" | "premium_annual";
  gateway?: XdigitexGateway;
  phone?: string;
  idempotencyKey?: string;
};

function appBaseUrl() {
  const raw = process.env.APP_BASE_URL;
  if (!raw) throw new Error("APP_BASE_URL_MISSING");
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("APP_BASE_URL_MUST_USE_HTTPS");
  return url.origin;
}

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: (parts[0] || "Spark").slice(0, 80),
    lastName: (parts.slice(1).join(" ") || "Student").slice(0, 80),
  };
}

export async function POST(request: Request) {
  // Preview uses the production backend only for read/authenticated UI inspection.
  // Never initiate a provider payment or create a pending enrolment from Preview.
  if (process.env.VERCEL_ENV === "preview") {
    return NextResponse.json({ error: "Payment initiation is disabled in Preview." }, { status: 403 });
  }
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const blocked = await getMaintenanceBlock(profile, "payments", "critical_write");
    if (blocked) return NextResponse.json({ error: blocked.message, maintenance: blocked }, { status: 503, headers: { "Retry-After": "60" } });

    let body: CheckoutBody;
    try { body = await request.json() as CheckoutBody; }
    catch { return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 }); }

    const orderTypeValue = body.orderType;
    const gatewayValue = body.gateway;
    const idempotencyKey = String(body.idempotencyKey || "");
    if ((orderTypeValue !== "course" && orderTypeValue !== "membership") ||
        (gatewayValue !== "card" && gatewayValue !== "mobile") ||
        !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
      return NextResponse.json({ error: "Choose a supported order and payment method." }, { status: 400 });
    }
    const orderType: "course" | "membership" = orderTypeValue;
    const gateway: XdigitexGateway = gatewayValue;
    if (gateway === "mobile" && !/^\+[1-9]\d{7,14}$/.test(String(body.phone || ""))) {
      return NextResponse.json({ error: "Enter a valid international phone number in E.164 format, including the country code." }, { status: 400 });
    }

    const db = createSupabaseAdminClient();
    const { data: settings, error: settingsError } = await db.from("commercial_settings")
      .select("value").eq("setting_key", "payment_providers").maybeSingle();
    if (settingsError) return NextResponse.json({ error: "Payment configuration could not be checked." }, { status: 503 });
    const provider = (settings?.value as { xdigitex?: { enabled?: boolean; gateways?: string[] } } | null)?.xdigitex;
    if (provider?.enabled !== true || !provider.gateways?.includes(gateway)) {
      return NextResponse.json({ error: "This Xdigitex payment method is not enabled by the Founder." }, { status: 503 });
    }
    if (!process.env.XDIGITEX_API_KEY || process.env.XDIGITEX_KYC_APPROVED !== "true") {
      return NextResponse.json({ error: "Xdigitex merchant activation is not complete." }, { status: 503 });
    }

    const streamKey = orderType === "course" ? "individual_course_sales" : "premium_learner_memberships";
    const { data: stream, error: streamError } = await db.from("commercial_revenue_streams")
      .select("status,enabled").eq("stream_key", streamKey).maybeSingle();
    if (streamError) return NextResponse.json({ error: "Commercial availability could not be checked." }, { status: 503 });
    if (!stream || stream.status !== "active" || stream.enabled !== true) {
      return NextResponse.json({ error: "This product is not currently available for paid checkout." }, { status: 503 });
    }

    let amountKes = 0;
    let course: { id: string; title: string; institution_id: string | null } | null = null;
    let planKey: "premium_monthly" | "premium_annual" | null = null;
    if (orderType === "course") {
      const courseId = String(body.courseId || "");
      if (!/^[0-9a-f-]{36}$/i.test(courseId)) return NextResponse.json({ error: "Invalid course reference." }, { status: 400 });
      const { data, error } = await db.from("courses").select("id,title,institution_id,price_kes,status")
        .eq("id", courseId).eq("status", "published").maybeSingle();
      if (error || !data) return NextResponse.json({ error: "This course is not available for checkout." }, { status: 404 });
      if (data.institution_id) return NextResponse.json({ error: "Institution course payments are not available through this checkout." }, { status: 409 });
      amountKes = Number(data.price_kes);
      course = data;
    } else {
      planKey = body.planKey === "premium_monthly" || body.planKey === "premium_annual" ? body.planKey : null;
      if (!planKey) return NextResponse.json({ error: "Select a valid Premium plan." }, { status: 400 });
      const { data, error } = await db.from("platform_pricing").select("amount_kes,currency")
        .eq("pricing_key", planKey).maybeSingle();
      if (error || !data || data.currency !== "KES") return NextResponse.json({ error: "This Premium plan is not currently available." }, { status: 404 });
      amountKes = Number(data.amount_kes);
    }
    if (!Number.isSafeInteger(amountKes) || amountKes < 1) {
      return NextResponse.json({ error: "This order does not have a valid whole-number KSh price." }, { status: 409 });
    }

    const { data: prior, error: priorError } = await db.from("payment_transactions")
      .select("id,status,provider,provider_checkout_id,provider_payload")
      .eq("idempotency_key", idempotencyKey).eq("payer_id", profile.id).maybeSingle();
    if (priorError) return NextResponse.json({ error: "Could not verify this checkout attempt." }, { status: 503 });
    if (prior) {
      if (prior.provider === "xdigitex" && prior.provider_checkout_id) {
        const priorPayload = prior.provider_payload as { redirect_url?: string } | null;
        return NextResponse.json({
          status: prior.status,
          reference: prior.provider_checkout_id,
          ...(typeof priorPayload?.redirect_url === "string" ? { redirectUrl: priorPayload.redirect_url } : {}),
          reused: true,
        });
      }
      return NextResponse.json({ error: "This checkout attempt has already been used. Start a new attempt." }, { status: 409 });
    }

    let openQuery = db.from("payment_transactions").select("id,status,provider_checkout_id")
      .eq("payer_id", profile.id).eq("order_type", orderType)
      .in("status", ["initiated", "pending"]);
    if (course) openQuery = openQuery.eq("course_id", course.id);
    const { data: openAttempts, error: openError } = await openQuery.order("created_at", { ascending: false }).limit(2);
    if (openError) return NextResponse.json({ error: "An earlier payment attempt could not be checked." }, { status: 503 });
    if (openAttempts?.length) {
      if (openAttempts.length === 1 && openAttempts[0].provider_checkout_id) {
        return NextResponse.json({ error: "A payment for this order is already awaiting confirmation.", reference: openAttempts[0].provider_checkout_id }, { status: 409 });
      }
      return NextResponse.json({ error: "An unresolved payment attempt requires reconciliation before another can be started." }, { status: 409 });
    }

    let enrollmentId: string | undefined;
    if (course) {
      const { data: existing, error } = await db.from("enrollments").select("id,status")
        .eq("course_id", course.id).eq("student_id", profile.id).maybeSingle();
      if (error) return NextResponse.json({ error: "Could not verify course enrolment." }, { status: 503 });
      if (existing?.status === "active" || existing?.status === "completed") {
        return NextResponse.json({ error: "You already have access to this course." }, { status: 409 });
      }
      if (existing?.id) {
        enrollmentId = existing.id;
        const { error: updateError } = await db.from("enrollments").update({ status: "pending" }).eq("id", enrollmentId);
        if (updateError) return NextResponse.json({ error: "Could not prepare course enrolment." }, { status: 503 });
      } else {
        const { data: created, error: createError } = await db.from("enrollments").insert({
          course_id: course.id, student_id: profile.id, status: "pending",
        }).select("id").single();
        if (createError || !created) return NextResponse.json({ error: "Could not prepare course enrolment." }, { status: 503 });
        enrollmentId = created.id;
      }
    }

    const metadata = course
      ? { course_title: course.title, gateway }
      : { plan_key: planKey, gateway };
    const { data: payment, error: paymentError } = await db.from("payment_transactions").insert({
      payer_id: profile.id,
      ...(enrollmentId ? { enrollment_id: enrollmentId } : {}),
      provider: "xdigitex",
      amount_kes: amountKes,
      amount_original: amountKes,
      currency: "KES",
      exchange_rate_kes: 1,
      ...(course ? { course_id: course.id } : {}),
      order_type: orderType,
      revenue_stream_key: streamKey,
      idempotency_key: idempotencyKey,
      status: "initiated",
      metadata,
    }).select("id").single();
    if (paymentError || !payment) return NextResponse.json({ error: "Could not create a payment attempt." }, { status: 409 });

    try {
      const baseUrl = appBaseUrl();
      const { firstName, lastName } = splitName(profile.full_name || "");
      const providerResponse = await initiateXdigitexPayment({
        amount: amountKes,
        currency: "KES",
        gateway,
        email: profile.email,
        ...(gateway === "mobile" ? { phone: body.phone } : {}),
        firstName,
        lastName,
        description: course ? `Spark Stack Academy: ${course.title}` : `Spark Stack Academy: ${planKey}`,
        callbackUrl: `${baseUrl}/payment-return`,
        webhookUrl: `${baseUrl}/api/payments/xdigitex/webhook`,
      });
      const { error: persistError } = await db.from("payment_transactions").update({
        provider_checkout_id: providerResponse.reference,
        status: "pending",
        provider_payload: providerResponse,
        updated_at: new Date().toISOString(),
      }).eq("id", payment.id);
      if (persistError) {
        await db.from("payment_transactions").update({
          failure_code: "XDIGITEX_REFERENCE_SAVE_FAILED",
          updated_at: new Date().toISOString(),
        }).eq("id", payment.id);
        return NextResponse.json({ error: "The provider accepted the payment request but its reference could not be saved. This attempt is held for reconciliation; do not retry." }, { status: 503 });
      }

      await replayWaitingXdigitexWebhooks(db, providerResponse.reference);
      return NextResponse.json({
        status: "pending",
        reference: providerResponse.reference,
        ...(gateway === "card" ? { redirectUrl: providerResponse.redirect_url } : {}),
        message: gateway === "card"
          ? "Continue to the secure Xdigitex card checkout. Access is granted only after authenticated payment confirmation."
          : "The mobile-money payment request has been submitted. Complete the prompt on your phone; access is granted only after authenticated payment confirmation.",
      });
    } catch (error) {
      const code = error instanceof Error ? error.message.slice(0, 120) : "XDIGITEX_SUBMISSION_UNKNOWN";
      await db.from("payment_transactions").update({
        failure_code: code,
        updated_at: new Date().toISOString(),
      }).eq("id", payment.id);
      return NextResponse.json({ error: "The provider request could not be safely confirmed. This attempt is held for reconciliation; do not start another payment yet." }, { status: 503 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 401;
    return NextResponse.json({ error: status === 403 ? "This account cannot use student checkout." : "Your session could not be verified. Sign in again." }, { status });
  }
}

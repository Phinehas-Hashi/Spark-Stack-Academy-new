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
    const { profile } = await requireAcademyUser(["student"]);
    const blocked = await getMaintenanceBlock(profile, "payments", "critical_write");
    if (blocked) return NextResponse.json({ error: blocked.message, maintenance: blocked }, { status: 503, headers: { "Retry-After": "60" } });
    const body = await request.json() as { courseId?: string; phone?: string; idempotencyKey?: string };
    const courseId = String(body.courseId || "");
    const idempotencyKey = String(body.idempotencyKey || "");
    if (!/^[0-9a-f-]{36}$/i.test(courseId) || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
      return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
    }

    let phone: string;
    try { phone = normalizeKenyanPhone(String(body.phone || "")); }
    catch { return NextResponse.json({ error: "Enter a valid Kenyan M-Pesa number, e.g. 0712345678." }, { status: 400 }); }

    const db = createSupabaseAdminClient();
    const { data: revenueStream, error: streamError } = await db.from("commercial_revenue_streams")
      .select("status,enabled").eq("stream_key","individual_course_sales").maybeSingle();
    if (streamError) return NextResponse.json({ error: "Commercial availability could not be checked." }, { status: 503 });
    if (!revenueStream || revenueStream.status !== "active" || revenueStream.enabled !== true) {
      return NextResponse.json({ error: "Individual course sales are not yet commercially activated by the Founder." }, { status: 503 });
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

    const { data: course, error: courseError } = await db.from("courses")
      .select("id,title,instructor_id,institution_id,price_kes,status")
      .eq("id", courseId).eq("status", "published").maybeSingle();
    if (courseError || !course) return NextResponse.json({ error: "This course is not available for checkout." }, { status: 404 });
    if (course.institution_id) return NextResponse.json({ error: "Institution course payments are not enabled until the institution merchant settlement is configured." }, { status: 409 });
    const amountKes = Number(course.price_kes);
    if (!Number.isSafeInteger(amountKes) || amountKes < 1) {
      return NextResponse.json({ error: "M-Pesa checkout requires a whole-number KSh course price." }, { status: 400 });
    }

    const { data: prior, error: priorError } = await db.from("payment_transactions")
      .select("id,status,provider_checkout_id").eq("idempotency_key", idempotencyKey)
      .eq("payer_id", profile.id).maybeSingle();

    if (priorError) {
      return NextResponse.json(
        { error: "Could not verify this checkout attempt. Please try again." },
        { status: 503 }
      );
    }
    if (prior) {
      if (prior.provider_checkout_id) {
        return NextResponse.json({ status: prior.status, checkoutRequestId: prior.provider_checkout_id, reused: true });
      }
      return NextResponse.json({ error: "This checkout attempt has already been used. Start a new attempt." }, { status: 409 });
    }

    const { data: openCourseAttempts, error: openCourseAttemptsError } = await db.from("payment_transactions")
      .select("id,status,provider_checkout_id")
      .eq("payer_id", profile.id).eq("course_id", courseId).eq("order_type", "course")
      .in("status", ["initiated", "pending"]).order("created_at", { ascending: false }).limit(2);
    if (openCourseAttemptsError) return NextResponse.json({ error: "An earlier course payment could not be checked. Do not start another payment yet." }, { status: 503 });
    if (openCourseAttempts?.length) {
      if (openCourseAttempts.length === 1 && openCourseAttempts[0].provider_checkout_id) {
        return NextResponse.json({
          status: openCourseAttempts[0].status,
          checkoutRequestId: openCourseAttempts[0].provider_checkout_id,
          reused: true,
          message: "An earlier course payment is still awaiting Safaricom confirmation. Do not start another payment.",
        });
      }
      return NextResponse.json({ error: "More than one course payment is unresolved. Do not start another payment; the existing attempts require reconciliation." }, { status: 409 });
    }

    const { data: existingEnrollment, error: enrollmentReadError } = await db.from("enrollments")
      .select("id,status").eq("course_id", courseId).eq("student_id", profile.id).maybeSingle();
    if (enrollmentReadError) return NextResponse.json({ error: "Could not verify course enrolment." }, { status: 500 });
    if (existingEnrollment?.status === "active" || existingEnrollment?.status === "completed") {
      return NextResponse.json({ error: "You already have access to this course." }, { status: 409 });
    }

    let enrollmentId = existingEnrollment?.id as string | undefined;
    if (enrollmentId) {
      const { error } = await db.from("enrollments").update({ status: "pending" }).eq("id", enrollmentId);
      if (error) return NextResponse.json({ error: "Could not prepare course enrolment." }, { status: 500 });
    } else {
      const { data, error } = await db.from("enrollments").insert({
        course_id: courseId, student_id: profile.id, status: "pending",
      }).select("id").single();
      if (error || !data) return NextResponse.json({ error: "Could not prepare course enrolment." }, { status: 500 });
      enrollmentId = data.id;
    }

    const { data: payment, error: paymentError } = await db.from("payment_transactions").insert({
      payer_id: profile.id,
      enrollment_id: enrollmentId,
      provider: "mpesa",
      amount_kes: amountKes,
      amount_original: amountKes,
      currency: "KES",
      exchange_rate_kes: 1,
      course_id: courseId,
      order_type: "course",
      revenue_stream_key: "individual_course_sales",
      idempotency_key: idempotencyKey,
      status: "initiated",
      metadata: { phone_number: phone, course_title: course.title },
    }).select("id").single();

    if (paymentError || !payment) {
      return NextResponse.json({ error: "Could not create a payment attempt. Refresh and try again." }, { status: 409 });
    }

    try {
      const providerResponse = await initiateMpesaStk({
        phone, amountKes, accountReference: "SSA" + payment.id.slice(0, 8),
      });
      await persistMpesaStkAcceptance({ db, paymentId: payment.id, response: providerResponse });

      return NextResponse.json({
        status: "pending",
        checkoutRequestId: providerResponse.CheckoutRequestID,
        message: "Payment request submitted to Safaricom. Check your phone for an M-Pesa prompt; delivery is not confirmed until Safaricom sends a callback.",
      });
    } catch (error) {
      if (error instanceof Error && (error.message === "PAYMENT_REFERENCE_SAVE_FAILED" || error.message === "MPESA_SUBMISSION_UNKNOWN")) {
        await db.from("payment_transactions").update({ failure_code: error.message, updated_at: new Date().toISOString() }).eq("id", payment.id);
        return NextResponse.json({ error: "Safaricom's response could not be confirmed or saved. This attempt is held for reconciliation; do not start another payment." }, { status: 503 });
      }
      await db.from("payment_transactions").update({
        status: "failed",
        failure_code: error instanceof Error ? error.message.slice(0, 120) : "MPESA_REQUEST_FAILED",
        updated_at: new Date().toISOString(),
      }).eq("id", payment.id);
      return NextResponse.json({ error: "M-Pesa could not start the payment prompt. Check the number and try again." }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: "Your session could not be verified. Sign in again." }, { status: 401 });
  }
}

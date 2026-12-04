import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
    const institutionId = new URL(request.url).searchParams.get("institutionId") || "";
    if (!/^[0-9a-f-]{36}$/i.test(institutionId)) return NextResponse.json({ error: "Select an institution workspace." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { data: membership } = await db.from("institution_members").select("institution_id,member_role")
      .eq("profile_id", profile.id).eq("institution_id", institutionId).eq("status", "active").maybeSingle();
    if (!membership || !["owner", "admin"].includes(membership.member_role)) return NextResponse.json({ error: "Institution finance permission required." }, { status: 403 });
    const { data, error } = await db.from("institution_course_orders")
      .select("id,course_id,student_id,amount_kes,status,provider_reference,created_at,expires_at,settled_at")
      .eq("institution_id", membership.institution_id).order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return NextResponse.json({ orders: data || [] });
  } catch { return NextResponse.json({ error: "Institution access could not be verified." }, { status: 403 }); }
}

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const body = await request.json() as { courseId?: string; idempotencyKey?: string };
    const courseId = String(body.courseId || "");
    const idempotencyKey = String(body.idempotencyKey || "");
    if (!/^[0-9a-f-]{36}$/i.test(courseId) || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) return NextResponse.json({ error: "Invalid institution course checkout." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { data: course, error } = await db.from("courses").select("id,title,price_kes,institution_id,status").eq("id", courseId).eq("status", "published").maybeSingle();
    if (error) throw error;
    if (!course?.institution_id || Number(course.price_kes) <= 0) return NextResponse.json({ error: "This is not a paid institution-owned course." }, { status: 409 });
    const [{ data: institution }, { data: merchant }, { data: existingEnrollment }, { data: prior }] = await Promise.all([
      db.from("institutions").select("id,name,application_status").eq("id", course.institution_id).maybeSingle(),
      db.from("institution_merchant_accounts").select("id,account_type,merchant_name,merchant_number,account_reference").eq("institution_id", course.institution_id).eq("status", "verified").order("verified_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("enrollments").select("id").eq("student_id", profile.id).eq("course_id", course.id).in("status", ["active", "completed"]).maybeSingle(),
      db.from("institution_course_orders").select("id,status,provider_reference,amount_kes").eq("student_id", profile.id).eq("idempotency_key", idempotencyKey).maybeSingle(),
    ]);
    if (!institution || institution.application_status !== "approved" || !merchant) return NextResponse.json({ error: "Institution merchant settlement is not yet verified." }, { status: 409 });
    if (existingEnrollment) return NextResponse.json({ error: "You are already enrolled in this course." }, { status: 409 });
    if (prior) return NextResponse.json({ order: prior, reused: true });
    const { data: order, error: orderError } = await db.from("institution_course_orders").insert({
      institution_id: course.institution_id, course_id: course.id, student_id: profile.id,
      merchant_account_id: merchant.id, amount_kes: Number(course.price_kes), idempotency_key: idempotencyKey,
    }).select("id,amount_kes,status,expires_at").single();
    if (orderError || !order) throw orderError;
    const paybillPrefix = String(merchant.account_reference || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 5).toUpperCase();
    const paybillReference = paybillPrefix ? paybillPrefix + order.id.replaceAll("-", "").slice(0, 12).toUpperCase() : order.id.replaceAll("-", "").slice(0, 17).toUpperCase();
    return NextResponse.json({
      order,
      settlement: {
        recipient: merchant.merchant_name, provider: "M-Pesa", accountType: merchant.account_type,
        merchantNumber: merchant.merchant_number, accountReference: merchant.account_type === "paybill" ? paybillReference : null,
        amountKes: Number(course.price_kes), paymentReference: paybillReference,
        instructions: merchant.account_type === "paybill"
          ? "Pay directly to the institution Paybill and enter the supplied account reference."
          : "Pay directly to the institution Till. Keep the M-Pesa receipt for confirmation.",
      },
      note: "Funds are paid directly to the institution's merchant account. Spark Stack Academy does not receive or hold this course payment.",
    }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Institution course checkout could not be created." }, { status: 400 });
  }
}

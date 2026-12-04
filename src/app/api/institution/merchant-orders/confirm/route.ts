import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
    const blocked = await getMaintenanceBlock(profile, "institution_finance", "critical_write");
    if (blocked) return NextResponse.json({ error: blocked.message }, { status: 503 });
    const body = await request.json() as { institutionId?: string; orderId?: string; providerReference?: string; amountKes?: number; receiptNote?: string };
    const institutionId = String(body.institutionId || "");
    const orderId = String(body.orderId || "");
    const reference = String(body.providerReference || "").trim();
    const amount = Number(body.amountKes);
    if (!/^[0-9a-f-]{36}$/i.test(institutionId) || !/^[0-9a-f-]{36}$/i.test(orderId) ||
        reference.length < 5 || reference.length > 80 || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Provide the institution, order, M-Pesa receipt reference and exact amount received." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    const { data: member } = await db.from("institution_members").select("institution_id,member_role")
      .eq("profile_id", profile.id).eq("institution_id", institutionId).eq("status", "active").maybeSingle();
    if (!member || !["owner", "admin"].includes(member.member_role)) return NextResponse.json({ error: "Institution finance permission required." }, { status: 403 });
    const { data: order } = await db.from("institution_course_orders").select("id,institution_id,status,amount_kes")
      .eq("id", orderId).eq("institution_id", institutionId).maybeSingle();
    if (!order) return NextResponse.json({ error: "Order not found in this institution." }, { status: 404 });
    const { data, error } = await db.rpc("confirm_institution_course_order", {
      p_order_id: orderId, p_actor_id: profile.id, p_provider_reference: reference,
      p_settlement_amount: amount, p_evidence: { receipt_note: String(body.receiptNote || "").slice(0, 500), confirmation_source: "institution_finance_review" },
    });
    if (error) throw error;
    await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: "institution_course_order_settlement_confirmed",
      resource_type: "institution_course_orders", resource_id: orderId,
      metadata: { institution_id: institutionId, provider_reference: reference, amount_kes: amount, enrollment_id: data?.enrollment_id },
    });
    return NextResponse.json({ success: true, ...data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Settlement confirmation failed.";
    return NextResponse.json({ error: message }, { status: message.includes("permission") ? 403 : 400 });
  }
}

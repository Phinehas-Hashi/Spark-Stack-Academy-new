import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("instructor_payout_requests")
      .select("id,instructor_id,period_start,period_end,amount_kes,payout_method,mpesa_phone,status,requested_at,reviewed_by,reviewed_at,provider_reference,paid_at")
      .order("requested_at", { ascending: false }).limit(200);
    if (error) throw error;
    const ids = [...new Set((data || []).map(x => x.instructor_id))];
    const { data: profiles } = ids.length ? await db.from("profiles").select("id,full_name,email").in("id", ids) : { data: [] };
    const names = new Map((profiles || []).map(x => [x.id, x]));
    return NextResponse.json({ payouts: (data || []).map(x => ({ ...x, instructor: names.get(x.instructor_id) || null })) });
  } catch { return NextResponse.json({ error: "Founder authorization required." }, { status: 403 }); }
}

export async function PATCH(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["founder"]);
    const body = await request.json() as { payoutRequestId?: string; action?: string; note?: string; providerReference?: string };
    const id = String(body.payoutRequestId || "");
    const action = String(body.action || "");
    const note = String(body.note || "").trim().slice(0, 500);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["approve", "reject", "processing", "paid"].includes(action)) {
      return NextResponse.json({ error: "Invalid payout review action." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    if (action === "paid") {
      const reference = String(body.providerReference || "").trim();
      if (reference.length < 5 || reference.length > 80) return NextResponse.json({ error: "Enter the confirmed M-Pesa B2C/provider transfer reference." }, { status: 400 });
      const { data, error } = await db.rpc("complete_instructor_payout", {
        p_payout_request_id: id, p_actor_id: profile.id, p_provider_reference: reference,
      });
      if (error) throw error;
      await db.from("audit_logs").insert({ actor_profile_id: profile.id, action: "instructor_payout_paid", resource_type: "instructor_payout_requests", resource_id: id, metadata: { provider_reference: reference, payment_transaction_id: data?.payment_transaction_id } });
      return NextResponse.json({ success: true, ...data });
    }
    const { data, error } = await db.rpc("review_instructor_payout", {
      p_payout_request_id: id, p_actor_id: profile.id, p_action: action, p_note: note,
    });
    if (error) throw error;
    await db.from("audit_logs").insert({ actor_profile_id: profile.id, action: "instructor_payout_" + action, resource_type: "instructor_payout_requests", resource_id: id, metadata: { note, status: data?.status } });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Payout review failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("xdigitex_webhook_inbox")
      .select("id,event_key,provider_reference,event_type,processing_status,attempts,last_error,received_at,verified_at,processed_at,dead_lettered_at")
      .in("processing_status", ["dead_lettered", "rejected"])
      .order("received_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return NextResponse.json({ exceptions: data || [] });
  } catch {
    return NextResponse.json({ error: "Founder authorization required." }, { status: 403 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["founder"]);
    const body = await request.json() as { eventId?: string; action?: string; note?: string };
    const id = String(body.eventId || "");
    const action = String(body.action || "");
    const note = String(body.note || "").trim().slice(0, 500);
    if (!/^[0-9a-f-]{36}$/i.test(id) || action !== "requeue" || note.length < 10) {
      return NextResponse.json({ error: "A valid event and a review note of at least 10 characters are required." }, { status: 400 });
    }

    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("xdigitex_webhook_inbox").update({
      processing_status: "failed",
      attempts: 0,
      next_retry_at: new Date().toISOString(),
      claim_token: null,
      claimed_at: null,
      dead_lettered_at: null,
      last_error: "Founder requeued after manual review: " + note,
    }).eq("id", id).eq("processing_status", "dead_lettered")
      .select("id,event_key,provider_reference,processing_status")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Only a dead-lettered event can be requeued. Rejected provider mismatches require investigation and cannot be automatically retried." }, { status: 409 });

    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profile.id,
      action: "xdigitex_recovery_event_requeued",
      resource_type: "xdigitex_webhook_inbox",
      resource_id: id,
      metadata: { event_key: data.event_key, provider_reference: data.provider_reference, review_note: note },
    });
    if (auditError) throw auditError;
    return NextResponse.json({ success: true, event: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Recovery event could not be requeued.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

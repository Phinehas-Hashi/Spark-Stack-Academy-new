import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const actions = ["approve", "activate", "pause", "reopen"] as const;
type Action = typeof actions[number];

export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const [{ data: streams, error: streamError }, { data: events, error: eventError }, { data: feeSetting, error: feeError }] = await Promise.all([
      db.from("commercial_revenue_streams").select("*").order("phase").order("name"),
      db.from("commercial_approval_events").select("id,stream_key,event_type,previous_status,new_status,note,created_at").order("created_at", { ascending: false }).limit(40),
      db.from("commercial_settings").select("value,description").eq("setting_key", "institution_transaction_fee").maybeSingle(),
    ]);
    if (streamError || eventError || feeError) throw streamError ?? eventError ?? feeError;
    return NextResponse.json({ streams: streams ?? [], events: events ?? [], institutionFee: feeSetting?.value ?? { enabled: false, rate_percent: 0, proposed_rate_percent: 2, requires_founder_approval: true } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load commercial controls.";
    return NextResponse.json({ error: message }, { status: message === "FORBIDDEN" ? 403 : 401 });
  }
}

export async function PATCH(request: Request) {
  let actor: string;
  try { actor = (await requireAcademyUser(["founder"])).profile.id; }
  catch { return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 }); }

  let body: { streamKey?: string; action?: Action; note?: string };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid commercial control request." }, { status: 400 }); }

  const streamKey = String(body.streamKey ?? "");
  const action = body.action as Action;
  const note = String(body.note ?? "").trim().slice(0, 500);
  if (!/^[a-z0-9_]{3,80}$/.test(streamKey) || !actions.includes(action)) {
    return NextResponse.json({ error: "Select a valid revenue stream and action." }, { status: 400 });
  }

  const db = createSupabaseAdminClient();
  const { data: current, error: readError } = await db.from("commercial_revenue_streams")
    .select("stream_key,status,enabled,approved_by,approved_at").eq("stream_key", streamKey).maybeSingle();
  if (readError || !current) return NextResponse.json({ error: "Revenue stream not found." }, { status: 404 });

  let nextStatus = current.status;
  let enabled = false;
  let approvedBy = current.approved_by;
  let approvedAt = current.approved_at;
  let eventType: string = String(action);

  if (action === "approve") {
    if (current.status === "active") return NextResponse.json({ error: "Pause the stream before changing its approval." }, { status: 409 });
    nextStatus = "approved"; approvedBy = actor; approvedAt = new Date().toISOString();
  } else if (action === "activate") {
    if (!current.approved_by || !current.approved_at || !["approved", "paused"].includes(current.status)) {
      return NextResponse.json({ error: "Approve this revenue stream before activation." }, { status: 409 });
    }
    nextStatus = "active"; enabled = true;
  } else if (action === "pause") {
    if (current.status !== "active") return NextResponse.json({ error: "Only an active revenue stream can be paused." }, { status: 409 });
    nextStatus = "paused";
  } else {
    if (current.status === "active") return NextResponse.json({ error: "Pause the stream before reopening it." }, { status: 409 });
    nextStatus = "proposed"; approvedBy = null; approvedAt = null; eventType = "reopened";
  }

  const { data: updated, error: updateError } = await db.from("commercial_revenue_streams").update({
    status: nextStatus, enabled, approved_by: approvedBy, approved_at: approvedAt,
    approval_note: note || null, updated_at: new Date().toISOString(),
  }).eq("stream_key", streamKey).select("*").single();
  if (updateError || !updated) {
    return NextResponse.json({ error: "The commercial status could not be updated." }, { status: 500 });
  }

  const { error: eventError } = await db.from("commercial_approval_events").insert({
    stream_key: streamKey, actor_profile_id: actor, event_type: eventType,
    previous_status: current.status, new_status: nextStatus, note,
  });
  if (eventError) {
    await db.from("commercial_revenue_streams").update({
      status: current.status, enabled: current.enabled, approved_by: current.approved_by,
      approved_at: current.approved_at, updated_at: new Date().toISOString(),
    }).eq("stream_key", streamKey);
    return NextResponse.json({ error: "The audit record could not be saved; the change was rolled back." }, { status: 500 });
  }

  await db.from("audit_logs").insert({
    actor_profile_id: actor, action: "commercial_revenue_stream_" + eventType,
    resource_type: "commercial_revenue_stream", resource_id: streamKey,
    metadata: { previous_status: current.status, new_status: nextStatus, enabled, note },
  });

  return NextResponse.json({ stream: updated });
}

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
  const { data, error } = await db.rpc("apply_commercial_revenue_stream_action", {
    p_stream_key: streamKey,
    p_action: action,
    p_actor: actor,
    p_note: note,
  });

  if (error) {
    console.error("Commercial revenue stream action failed", error.message);
    return NextResponse.json({ error: "The commercial change and its audit records could not be saved." }, { status: 500 });
  }

  const result = data as { status?: string; message?: string; stream?: unknown } | null;
  if (result?.status === "not_found") {
    return NextResponse.json({ error: "Revenue stream not found." }, { status: 404 });
  }
  if (result?.status === "conflict") {
    return NextResponse.json({ error: result.message || "This commercial transition is not allowed." }, { status: 409 });
  }
  if (result?.status !== "updated") {
    return NextResponse.json({ error: "The commercial action was not accepted." }, { status: 400 });
  }

  return NextResponse.json({ stream: result.stream });
}

import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSparkAIPortal, getSparkAIErrorStatus, isSparkAIPortal } from "@/lib/spark-ai/server";

export const runtime = "nodejs";

function cleanContext(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const input = value as Record<string, unknown>;
  const output: Record<string, string> = {};
  for (const key of ["courseId", "lessonId", "institutionId"]) {
    const candidate = input[key];
    if (typeof candidate === "string" && /^[0-9a-f-]{36}$/i.test(candidate)) output[key] = candidate;
  }
  return output;
}

export async function GET(request: Request) {
  try {
    const { profile } = await requireAcademyUser();
    const portal = getSparkAIPortal(profile.role);
    if (!portal) return NextResponse.json({ error: "Your account cannot access Spark AI." }, { status: 403 });
    const requested = new URL(request.url).searchParams.get("portal");
    if (requested && requested !== portal) return NextResponse.json({ error: "This portal is not available to your account." }, { status: 403 });
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("spark_ai_conversations")
      .select("id,portal,title,context,status,created_at,updated_at,last_message_at")
      .eq("profile_id", profile.id).eq("portal", portal).eq("status", "active")
      .order("last_message_at", { ascending: false }).limit(50);
    if (error) throw error;
    return NextResponse.json({ conversations: data ?? [], portal });
  } catch (error) {
    console.error("Spark AI conversation list failed", error);
    return NextResponse.json({ error: "Unable to load Spark AI conversations." }, { status: getSparkAIErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser();
    const portal = getSparkAIPortal(profile.role);
    if (!portal) return NextResponse.json({ error: "Your account cannot access Spark AI." }, { status: 403 });
    const raw = await request.text();
    if (raw.length > 4000) return NextResponse.json({ error: "Conversation details are too large." }, { status: 413 });
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 }); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return NextResponse.json({ error: "The request body must be a JSON object." }, { status: 400 });
    const body = parsed as { portal?: unknown; title?: unknown; context?: unknown };
    if (body.portal !== undefined && (!isSparkAIPortal(body.portal) || body.portal !== portal)) {
      return NextResponse.json({ error: "You cannot create a conversation in another portal." }, { status: 403 });
    }
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "New conversation";
    const context = cleanContext(body.context);
    const db = createSupabaseAdminClient();
    if (portal === "institution" && context.institutionId) {
      const [{ data: membership }, { data: owned }] = await Promise.all([
        db.from("institution_members").select("institution_id").eq("profile_id", profile.id).eq("institution_id", context.institutionId).eq("status", "active").maybeSingle(),
        db.from("institutions").select("id").eq("id", context.institutionId).eq("created_by", profile.id).maybeSingle(),
      ]);
      if (!membership && !owned) return NextResponse.json({ error: "You do not have access to this institution workspace." }, { status: 403 });
    }
    const { data, error } = await db.from("spark_ai_conversations")
      .insert({ profile_id: profile.id, portal, title: title || "New conversation", context })
      .select("id,portal,title,context,status,created_at,updated_at,last_message_at").single();
    if (error) throw error;
    return NextResponse.json({ conversation: data }, { status: 201 });
  } catch (error) {
    console.error("Spark AI conversation creation failed", error);
    return NextResponse.json({ error: "Unable to create a Spark AI conversation." }, { status: getSparkAIErrorStatus(error) });
  }
}

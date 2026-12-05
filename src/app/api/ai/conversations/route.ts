import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const url = new URL(request.url);
    const courseId = url.searchParams.get("courseId");
    if (courseId && !UUID.test(courseId)) return NextResponse.json({ error: "Invalid course." }, { status: 400 });
    const db = createSupabaseAdminClient();
    let query = db.from("ai_conversations").select("id,course_id,title,created_at,updated_at,expires_at")
      .eq("user_id", profile.id).gt("expires_at", new Date().toISOString())
      .order("updated_at", { ascending: false }).limit(30);
    if (courseId) query = query.eq("course_id", courseId);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ conversations: data ?? [], retentionDays: 30 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "FORBIDDEN" ? 403 : message === "UNAUTHENTICATED" || message === "ACCOUNT_NOT_ACTIVE" ? 401 : 500;
    return NextResponse.json({ error: status === 500 ? "Could not load Spark AI conversations." : "Your Academy session is not authorised." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const body = await request.json().catch(() => null) as { courseId?: string; title?: string } | null;
    const courseId = String(body?.courseId ?? "");
    const title = String(body?.title ?? "New conversation").trim().slice(0, 120) || "New conversation";
    if (!UUID.test(courseId)) return NextResponse.json({ error: "Choose a valid course." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const [{ data: course }, { data: enrollment }] = await Promise.all([
      db.from("courses").select("id").eq("id", courseId).eq("status", "published").maybeSingle(),
      db.from("enrollments").select("id").eq("student_id", profile.id).eq("course_id", courseId).in("status", ["active","completed"]).maybeSingle(),
    ]);
    if (!course || !enrollment) return NextResponse.json({ error: "You do not have access to this course." }, { status: 403 });
    const { data, error } = await db.from("ai_conversations").insert({
      user_id: profile.id, course_id: courseId, title,
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    }).select("id,course_id,title,created_at,updated_at,expires_at").single();
    if (error) throw error;
    return NextResponse.json({ conversation: data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "FORBIDDEN" ? 403 : message === "UNAUTHENTICATED" || message === "ACCOUNT_NOT_ACTIVE" ? 401 : 500;
    return NextResponse.json({ error: status === 500 ? "Could not create a Spark AI conversation." : "Your Academy session is not authorised." }, { status });
  }
}

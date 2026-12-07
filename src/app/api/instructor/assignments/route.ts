import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f-]{36}$/i;

export async function POST(request: Request) {
  const form = await request.formData();
  const assignmentId = String(form.get("assignmentId") || "");
  const courseId = String(form.get("courseId") || "");
  const lessonId = String(form.get("lessonId") || "") || null;
  const moduleId = String(form.get("moduleId") || "") || null;
  const title = String(form.get("title") || "").trim();
  const instructions = String(form.get("instructions") || "").trim();
  const due = String(form.get("dueAt") || "");
  const max = Number(form.get("maxScore") || 100);
  const action = String(form.get("action") || "save");
  const back = new URL("/instructor/assignments", request.url);

  try {
    const { profile } = await requireAcademyUser(["instructor"]);
    const maintenance = await getMaintenanceBlock(profile, "course_publishing", "critical_write");
    if (maintenance) {
      back.searchParams.set("maintenance", "1");
      return NextResponse.redirect(back, 303);
    }
    const db = createSupabaseAdminClient();

    if (action === "publish" && uuid.test(assignmentId)) {
      const { data: draft } = await db.from("assignments").select("id,status").eq("id", assignmentId).eq("instructor_id", profile.id).maybeSingle();
      if (!draft || draft.status !== "draft") return NextResponse.redirect(back, 303);
      const { error } = await db.from("assignments").update({ status: "published", published_at: new Date().toISOString() }).eq("id", assignmentId).eq("instructor_id", profile.id);
      if (error) throw error;
      back.searchParams.set("published", "1");
      return NextResponse.redirect(back, 303);
    }

    if (!uuid.test(courseId) || title.length < 3 || title.length > 120 || instructions.length < 10 || instructions.length > 5000 ||
      !Number.isInteger(max) || max < 1 || max > 1000 || (lessonId && !uuid.test(lessonId)) || (moduleId && !uuid.test(moduleId))) {
      back.searchParams.set("error", "validation");
      return NextResponse.redirect(back, 303);
    }
    const { data: course } = await db.from("courses").select("id").eq("id", courseId).eq("instructor_id", profile.id).maybeSingle();
    if (!course) return NextResponse.redirect(back, 303);

    if (moduleId) {
      const { data: module } = await db.from("course_modules").select("id").eq("id", moduleId).eq("course_id", courseId).maybeSingle();
      if (!module) return NextResponse.redirect(back, 303);
    }
    if (lessonId) {
      const { data: lesson } = await db.from("course_lessons").select("id,module_id").eq("id", lessonId).eq("course_id", courseId).maybeSingle();
      if (!lesson || (moduleId && lesson.module_id !== moduleId)) return NextResponse.redirect(back, 303);
    }

    const status = action === "publish" ? "published" : "draft";
    const { error } = await db.from("assignments").insert({
      course_id: courseId, instructor_id: profile.id, lesson_id: lessonId, module_id: moduleId,
      title, instructions, due_at: due ? new Date(due).toISOString() : null, max_score: max,
      status, published_at: status === "published" ? new Date().toISOString() : null,
    });
    if (error) throw error;
    back.searchParams.set(status === "published" ? "published" : "created", "1");
    return NextResponse.redirect(back, 303);
  } catch {
    back.searchParams.set("error", "save-failed");
    return NextResponse.redirect(back, 303);
  }
}

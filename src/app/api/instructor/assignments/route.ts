import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f-]{36}$/i;
function parseEAT(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + ":00+03:00");
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function POST(request: Request) {
  const form = await request.formData();
  const assignmentId = String(form.get("assignmentId") || "");
  const courseId = String(form.get("courseId") || "");
  const lessonId = String(form.get("lessonId") || "") || null;
  const moduleId = String(form.get("moduleId") || "") || null;
  const title = String(form.get("title") || "").trim();
  const instructions = String(form.get("instructions") || "").trim();
  const opensInput = String(form.get("opensAt") || "");
  const dueInput = String(form.get("dueAt") || "");
  const opensAt = opensInput ? parseEAT(opensInput) : null;
  const dueAt = dueInput ? parseEAT(dueInput) : null;
  const allowLate = form.get("allowLateSubmissions") === "true";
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
      const { data: draft } = await db.from("assignments").select("id,status")
        .eq("id", assignmentId).eq("instructor_id", profile.id).maybeSingle();
      if (!draft || draft.status !== "draft") return NextResponse.redirect(back, 303);
      const { error } = await db.from("assignments").update({
        status: "published", published_at: new Date().toISOString(),
      }).eq("id", assignmentId).eq("instructor_id", profile.id);
      if (error) throw error;
      back.searchParams.set("published", "1");
      return NextResponse.redirect(back, 303);
    }

    if (!uuid.test(courseId) || title.length < 3 || title.length > 120 ||
      instructions.length < 10 || instructions.length > 5000 ||
      !Number.isInteger(max) || max < 1 || max > 1000 ||
      !moduleId || !uuid.test(moduleId) || (lessonId && !uuid.test(lessonId)) ||
      (opensInput && !opensAt) || (dueInput && !dueAt) ||
      (opensAt && dueAt && new Date(opensAt).getTime() >= new Date(dueAt).getTime())) {
      back.searchParams.set("error", "validation");
      return NextResponse.redirect(back, 303);
    }

    const { data: course } = await db.from("courses").select("id")
      .eq("id", courseId).eq("instructor_id", profile.id).maybeSingle();
    if (!course) return NextResponse.redirect(back, 303);

    const { data: module } = await db.from("course_modules").select("id")
      .eq("id", moduleId).eq("course_id", courseId).maybeSingle();
    if (!module) return NextResponse.redirect(back, 303);

    if (lessonId) {
      const { data: lesson } = await db.from("course_lessons").select("id,module_id")
        .eq("id", lessonId).eq("course_id", courseId).maybeSingle();
      if (!lesson || lesson.module_id !== moduleId) return NextResponse.redirect(back, 303);
    }

    const status = action === "publish" ? "published" : "draft";
    const { error } = await db.from("assignments").insert({
      course_id: courseId,
      instructor_id: profile.id,
      lesson_id: lessonId,
      module_id: moduleId,
      title,
      instructions,
      submission_opens_at: opensAt,
      due_at: dueAt,
      allow_late_submissions: allowLate,
      max_score: max,
      status,
      published_at: status === "published" ? new Date().toISOString() : null,
    });
    if (error) throw error;
    back.searchParams.set(status === "published" ? "published" : "created", "1");
    return NextResponse.redirect(back, 303);
  } catch {
    back.searchParams.set("error", "save-failed");
    return NextResponse.redirect(back, 303);
  }
}

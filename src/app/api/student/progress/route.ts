import { randomBytes } from "node:crypto";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const form = await request.formData();
  const courseId = String(form.get("courseId") || "");
  const lessonId = String(form.get("lessonId") || "");
  const url = new URL("/student/course-player", request.url);
  url.searchParams.set("courseId", courseId);
  url.searchParams.set("lessonId", lessonId);
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const blocked = await getMaintenanceBlock(profile, "course_access", "critical_write");
    if (blocked) { url.searchParams.set("error", "maintenance"); return NextResponse.redirect(url, 303); }
    const db = createSupabaseAdminClient();
    const [{ data: enrollment }, { data: target }, { data: lessons }, { data: modules }] = await Promise.all([
      db.from("enrollments").select("id").eq("student_id", profile.id).eq("course_id", courseId).in("status", ["active", "completed"]).maybeSingle(),
      db.from("course_lessons").select("id,module_id,is_preview").eq("id", lessonId).eq("course_id", courseId).maybeSingle(),
      db.from("course_lessons").select("id,module_id,position,is_preview").eq("course_id", courseId),
      db.from("course_modules").select("id,position").eq("course_id", courseId),
    ]);
    if (!enrollment || !target || !lessons?.length) return NextResponse.redirect(new URL("/student/my-courses", request.url), 303);

    const { data: courseProgress } = await db.from("course_progress").select("lesson_id,completed").eq("enrollment_id", enrollment.id).eq("completed", true);
    const moduleOrder = new Map((modules ?? []).map(m => [m.id, m.position]));
    const ordered = [...lessons].sort((a, b) => (moduleOrder.get(a.module_id) ?? 0) - (moduleOrder.get(b.module_id) ?? 0) || a.position - b.position);
    const targetIndex = ordered.findIndex(item => item.id === lessonId);
    const completed = new Set((courseProgress ?? []).map(item => item.lesson_id));
    if (targetIndex < 0 || ordered.slice(0, targetIndex).some(item => !item.is_preview && !completed.has(item.id))) {
      url.searchParams.set("error", "lesson-locked");
      return NextResponse.redirect(url, 303);
    }

    const now = new Date().toISOString();
    const { error } = await db.from("course_progress").upsert({
      enrollment_id: enrollment.id, course_id: courseId, lesson_id: lessonId,
      completed: true, completed_at: now, updated_at: now,
    }, { onConflict: "enrollment_id,lesson_id" });
    if (error) { url.searchParams.set("error", "progress-save-failed"); return NextResponse.redirect(url, 303); }

    await db.from("student_reward_ledger").upsert({
      student_id: profile.id, event_key: "lesson_complete:" + lessonId, points: 10, source_type: "lesson", source_id: lessonId,
    }, { onConflict: "student_id,event_key", ignoreDuplicates: true });

    const [{ data: allLessons }, { data: updatedCompleted }, { data: course }] = await Promise.all([
      db.from("course_lessons").select("id").eq("course_id", courseId),
      db.from("course_progress").select("lesson_id").eq("enrollment_id", enrollment.id).eq("completed", true),
      db.from("courses").select("title").eq("id", courseId).maybeSingle(),
    ]);
    if (allLessons?.length && allLessons.every(item => (updatedCompleted ?? []).some(done => done.lesson_id === item.id))) {
      const completedAt = new Date().toISOString();
      await db.from("enrollments").update({ status: "completed", completed_at: completedAt }).eq("id", enrollment.id);
      const certificateNumber = "SSA-" + Date.now() + "-" + randomBytes(3).toString("hex").toUpperCase();
      await db.from("certificates").upsert({
        enrollment_id: enrollment.id, student_id: profile.id, course_id: courseId,
        certificate_number: certificateNumber, verification_data: { issuedBy: "Spark Stack Academy", completionRule: "all_lessons_completed" },
      }, { onConflict: "enrollment_id", ignoreDuplicates: true });
      await db.from("student_reward_ledger").upsert({
        student_id: profile.id, event_key: "course_complete:" + courseId, points: 100, source_type: "course", source_id: courseId,
      }, { onConflict: "student_id,event_key", ignoreDuplicates: true });
      await db.from("notifications").insert({
        recipient_id: profile.id, notification_type: "course_completed", title: "Course completed",
        body: "You completed " + (course?.title ?? "your course") + ". Your certificate is now available.",
        action_url: "/student/certificates",
      });
    }
    return NextResponse.redirect(url, 303);
  } catch {
    return NextResponse.redirect(new URL("/login", request.url), 303);
  }
}
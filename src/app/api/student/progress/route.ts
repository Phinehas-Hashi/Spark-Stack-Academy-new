import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  try {
    const body = await request.json() as {
      courseId?: string;
      lessonId?: string;
      positionSeconds?: number;
    };
    const courseId = String(body.courseId || "");
    const lessonId = String(body.lessonId || "");
    const positionSeconds = Math.floor(Number(body.positionSeconds));

    if (
      !/^[0-9a-f-]{36}$/i.test(courseId) ||
      !/^[0-9a-f-]{36}$/i.test(lessonId) ||
      !Number.isFinite(positionSeconds) ||
      positionSeconds < 0 ||
      positionSeconds > 86400
    ) {
      return NextResponse.json({ error: "Invalid playback progress." }, { status: 400 });
    }

    const { profile } = await requireAcademyUser(["student"]);
    const blocked = await getMaintenanceBlock(profile, "course_access", "critical_write");
    if (blocked) {
      return NextResponse.json({ error: "Course progress is temporarily unavailable." }, { status: 423 });
    }

    const db = createSupabaseAdminClient();
    const [{ data: enrollment }, { data: lesson }] = await Promise.all([
      db.from("enrollments")
        .select("id,course_version_id")
        .eq("student_id", profile.id)
        .eq("course_id", courseId)
        .in("status", ["active", "completed"])
        .maybeSingle(),
      db.from("course_lessons")
        .select("id")
        .eq("id", lessonId)
        .eq("course_id", courseId)
        .maybeSingle(),
    ]);

    if (!enrollment || !lesson) {
      return NextResponse.json({ error: "Course access could not be verified." }, { status: 403 });
    }

    const { data: existing, error: lookupError } = await db.from("course_progress")
      .select("id")
      .eq("enrollment_id", enrollment.id)
      .eq("course_version_id", enrollment.course_version_id)
      .eq("lesson_id", lessonId)
      .maybeSingle();
    if (lookupError) {
      return NextResponse.json({ error: "Could not read playback progress." }, { status: 500 });
    }

    const now = new Date().toISOString();
    const result = existing
      ? await db.from("course_progress")
          .update({ last_position_seconds: positionSeconds, updated_at: now })
          .eq("id", existing.id)
      : await db.from("course_progress").insert({
          enrollment_id: enrollment.id,
          course_id: courseId,
          course_version_id: enrollment.course_version_id,
          lesson_id: lessonId,
          last_position_seconds: positionSeconds,
          updated_at: now,
        });

    if (result.error) {
      return NextResponse.json({ error: "Could not save playback progress." }, { status: 500 });
    }
    return NextResponse.json({ success: true, positionSeconds });
  } catch {
    return NextResponse.json({ error: "Unable to save playback progress." }, { status: 401 });
  }
}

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
    if (blocked) {
      url.searchParams.set("error", "maintenance");
      return NextResponse.redirect(url, 303);
    }

    const db = createSupabaseAdminClient();
    const [{ data: enrollment }, { data: lesson }] = await Promise.all([
      db.from("enrollments")
        .select("id,course_version_id")
        .eq("student_id", profile.id)
        .eq("course_id", courseId)
        .in("status", ["active", "completed"])
        .maybeSingle(),
      db.from("course_lessons")
        .select("id")
        .eq("id", lessonId)
        .eq("course_id", courseId)
        .maybeSingle(),
    ]);

    if (!enrollment || !lesson) {
      return NextResponse.redirect(new URL("/student/my-courses", request.url), 303);
    }

    const now = new Date().toISOString();
    const { error } = await db.from("course_progress").upsert({
      enrollment_id: enrollment.id,
      course_id: courseId,
      course_version_id: enrollment.course_version_id,
      lesson_id: lessonId,
      completed: true,
      completed_at: now,
      updated_at: now,
    }, { onConflict: "enrollment_id,lesson_id" });

    if (error) {
      url.searchParams.set("error", "progress-save-failed");
      return NextResponse.redirect(url, 303);
    }

    await db.from("student_reward_ledger").upsert({
      student_id: profile.id,
      event_key: "lesson_complete:" + lessonId,
      points: 10,
      source_type: "lesson",
      source_id: lessonId,
    }, { onConflict: "student_id,event_key", ignoreDuplicates: true });

    const [
      { data: allLessons },
      { data: completed },
      { data: course },
    ] = await Promise.all([
      db.from("course_lessons").select("id").eq("course_id", courseId),
      db.from("course_progress")
        .select("lesson_id")
        .eq("enrollment_id", enrollment.id)
        .eq("course_version_id", enrollment.course_version_id)
        .eq("completed", true),
      db.from("courses").select("title").eq("id", courseId).maybeSingle(),
    ]);

    if (
      allLessons?.length &&
      allLessons.every(item => (completed ?? []).some(done => done.lesson_id === item.id))
    ) {
      await db.from("notifications").insert({
        recipient_id: profile.id,
        notification_type: "course_lessons_completed",
        title: "Course lessons completed",
        body: "You completed all lessons in " + (course?.title ?? "your course") +
          ". Complete any required assessments and practical work before certificate eligibility is reviewed.",
        action_url: "/student/assignments",
      });
    }

    return NextResponse.redirect(url, 303);
  } catch {
    return NextResponse.redirect(new URL("/login", request.url), 303);
  }
}

import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { canAccessLearningAssessment } from "@/lib/student/assessment-access";

export const runtime = "nodejs";
const uuid = /^[0-9a-f-]{36}$/i;

export async function POST(request: Request) {
  const form = await request.formData();
  const assignmentId = String(form.get("assignmentId") || "");
  const submissionText = String(form.get("submissionText") || "").trim();
  const requestedReturn = String(form.get("returnTo") || "");
  const safeReturn = requestedReturn.startsWith("/student/course-player?") || requestedReturn.startsWith("/student/assignment-details?")
    ? requestedReturn
    : "/student/assignments";
  const back = new URL(safeReturn, request.url);
  if (!uuid.test(assignmentId) || submissionText.length < 5 || submissionText.length > 12000) {
    return NextResponse.redirect(back, 303);
  }

  try {
    const { profile } = await requireAcademyUser(["student"]);
    const blocked = await getMaintenanceBlock(profile, "course_access", "critical_write");
    if (blocked) {
      back.searchParams.set("error", "maintenance");
      return NextResponse.redirect(back, 303);
    }

    const db = createSupabaseAdminClient();
    const { data: assignment } = await db.from("assignments")
      .select("id,course_id,submission_opens_at,due_at,allow_late_submissions,title,lesson_id,module_id")
      .eq("id", assignmentId).eq("status", "published").maybeSingle();
    if (!assignment) return NextResponse.redirect(back, 303);

    const now = Date.now();
    const opensAt = assignment.submission_opens_at ? new Date(assignment.submission_opens_at).getTime() : null;
    const dueAt = assignment.due_at ? new Date(assignment.due_at).getTime() : null;
    if (opensAt !== null && now < opensAt) {
      back.searchParams.set("error", "not-open");
      return NextResponse.redirect(back, 303);
    }
    const isLate = dueAt !== null && now > dueAt;
    if (isLate && !assignment.allow_late_submissions) {
      back.searchParams.set("error", "closed");
      return NextResponse.redirect(back, 303);
    }

    const { data: enrollment } = await db.from("enrollments").select("id")
      .eq("student_id", profile.id).eq("course_id", assignment.course_id)
      .in("status", ["active", "completed"]).maybeSingle();
    if (!enrollment) return NextResponse.redirect(back, 303);

    if ((assignment.lesson_id || assignment.module_id) &&
      !(await canAccessLearningAssessment(db, enrollment.id, assignment.course_id, assignment.lesson_id, assignment.module_id, true))) {
      return NextResponse.redirect(back, 303);
    }

    const { data: course } = await db.from("courses").select("instructor_id")
      .eq("id", assignment.course_id).maybeSingle();
    const status = isLate ? "late" : "submitted";
    const submittedAt = new Date().toISOString();
    const { error } = await db.from("assignment_submissions").upsert({
      assignment_id: assignmentId,
      course_id: assignment.course_id,
      student_id: profile.id,
      submission: { text: submissionText },
      submitted_at: submittedAt,
      status,
    }, { onConflict: "assignment_id,student_id" });

    if (error) {
      back.searchParams.set("error", "submit-failed");
    } else {
      back.searchParams.set("submitted", "1");
      if (course?.instructor_id) {
        await db.from("notifications").insert({
          recipient_id: course.instructor_id,
          notification_type: "assignment_submission",
          title: "New assignment submission",
          body: profile.full_name + " submitted " + assignment.title + ".",
          action_url: "/instructor/assignments",
        });
      }
    }
    return NextResponse.redirect(back, 303);
  } catch {
    return NextResponse.redirect(new URL("/login", request.url), 303);
  }
}

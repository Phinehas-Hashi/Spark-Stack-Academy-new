import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const back = new URL("/admin/courses", request.url);

  try {
    const { profile } = await requireAcademyUser(["admin"]);
    const form = await request.formData();
    const courseId = String(form.get("courseId") || "");
    const action = String(form.get("action") || "");
    const reason = String(form.get("reason") || "").trim();

    if (
      !/^[0-9a-f-]{36}$/i.test(courseId) ||
      !["review", "approve", "reject"].includes(action) ||
      (action === "reject" && reason.length < 5)
    ) {
      back.searchParams.set("error", "invalid");
      return NextResponse.redirect(back, 303);
    }

    const db = createSupabaseAdminClient();
    const { data: course, error: readError } = await db
      .from("courses")
      .select("id,title,status,instructor_id")
      .eq("id", courseId)
      .maybeSingle();

    if (readError || !course) {
      back.searchParams.set("error", "not-found");
      return NextResponse.redirect(back, 303);
    }

    let nextStatus: string;
    if (action === "review" && course.status === "submitted") {
      nextStatus = "under_review";
    } else if (action === "approve" && course.status === "under_review") {
      const [{ count: moduleCount, error: moduleError }, { count: lessonCount, error: lessonError }] =
        await Promise.all([
          db.from("course_modules").select("id", { count: "exact", head: true }).eq("course_id", courseId),
          db.from("course_lessons").select("id", { count: "exact", head: true }).eq("course_id", courseId),
        ]);

      if (moduleError || lessonError) throw moduleError || lessonError;
      if (!moduleCount || !lessonCount) {
        back.searchParams.set("error", "incomplete");
        return NextResponse.redirect(back, 303);
      }

      nextStatus = "published";
    } else if (action === "reject" && course.status === "under_review") {
      nextStatus = "rejected";
    } else {
      back.searchParams.set("error", "transition");
      return NextResponse.redirect(back, 303);
    }

    const update: Record<string, unknown> = {
      status: nextStatus,
      updated_at: new Date().toISOString(),
    };
    if (nextStatus === "published") update.published_at = new Date().toISOString();
    if (nextStatus === "rejected") update.published_at = null;

    const { data: changed, error: updateError } = await db
      .from("courses")
      .update(update)
      .eq("id", courseId)
      .eq("status", course.status)
      .select("id")
      .maybeSingle();

    if (updateError) throw updateError;
    if (!changed) {
      back.searchParams.set("error", "transition");
      return NextResponse.redirect(back, 303);
    }

    const metadata: Record<string, unknown> = {
      from: course.status,
      to: nextStatus,
      title: course.title,
    };
    if (action === "reject") metadata.reason = reason;

    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profile.id,
      action: "course_" + action,
      resource_type: "course",
      resource_id: courseId,
      metadata,
    });
    if (auditError) throw auditError;

    const noticeTitle =
      nextStatus === "published"
        ? "Your course has been approved"
        : nextStatus === "rejected"
          ? "Course review requires changes"
          : "Your course is now under review";
    const noticeBody =
      nextStatus === "published"
        ? course.title + " is approved and published in the Academy marketplace."
        : nextStatus === "rejected"
          ? course.title + " was not approved. Reviewer note: " + reason
          : course.title + " has entered the Academy review queue.";

    await db.from("notifications").insert({
      recipient_id: course.instructor_id,
      notification_type: "course_review",
      title: noticeTitle,
      body: noticeBody,
      action_url: "/instructor/courses",
      metadata: { courseId, status: nextStatus },
    });

    back.searchParams.set("updated", "1");
  } catch {
    back.searchParams.set("error", "failed");
  }

  return NextResponse.redirect(back, 303);
}

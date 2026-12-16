import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";

const uuid = /^[0-9a-f-]{36}$/i;
const eventTypes = new Set(["teaching_session", "office_hours", "personal", "other"]);

// datetime-local values are local wall-clock values. Academy schedules use East Africa Time.
function parseEAT(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + ":00+03:00");
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function POST(request: Request) {
  const form = await request.formData();
  const action = String(form.get("action") || "create");
  const eventId = String(form.get("eventId") || "");
  const back = new URL("/instructor/calendar", request.url);

  try {
    const { profile } = await requireAcademyUser(["instructor"]);
    const blocked = await getMaintenanceBlock(profile, "course_publishing", "critical_write");
    if (blocked) {
      back.searchParams.set("maintenance", "1");
      return NextResponse.redirect(back, 303);
    }

    const db = createSupabaseAdminClient();

    if (action === "delete") {
      if (!uuid.test(eventId)) {
        back.searchParams.set("error", "invalid-event");
        return NextResponse.redirect(back, 303);
      }
      const { error } = await db.from("instructor_calendar_events")
        .delete().eq("id", eventId).eq("instructor_id", profile.id);
      if (error) throw error;
      back.searchParams.set("deleted", "1");
      return NextResponse.redirect(back, 303);
    }

    const courseId = String(form.get("courseId") || "") || null;
    const type = String(form.get("eventType") || "teaching_session");
    const title = String(form.get("title") || "").trim();
    const description = String(form.get("description") || "").trim();
    const startsAt = parseEAT(String(form.get("startsAt") || ""));
    const endsAt = parseEAT(String(form.get("endsAt") || ""));

    if (title.length < 3 || title.length > 120 || description.length > 2000 ||
        !eventTypes.has(type) || !startsAt || !endsAt ||
        new Date(endsAt).getTime() <= new Date(startsAt).getTime() ||
        (courseId && !uuid.test(courseId))) {
      back.searchParams.set("error", "validation");
      return NextResponse.redirect(back, 303);
    }

    if (courseId) {
      const { data: course } = await db.from("courses").select("id")
        .eq("id", courseId).eq("instructor_id", profile.id).maybeSingle();
      if (!course) {
        back.searchParams.set("error", "invalid-course");
        return NextResponse.redirect(back, 303);
      }
    }

    const values = {
      instructor_id: profile.id,
      course_id: courseId,
      event_type: type,
      title,
      description,
      starts_at: startsAt,
      ends_at: endsAt,
      updated_at: new Date().toISOString(),
    };

    if (action === "update" && uuid.test(eventId)) {
      const { error } = await db.from("instructor_calendar_events").update(values)
        .eq("id", eventId).eq("instructor_id", profile.id);
      if (error) throw error;
      back.searchParams.set("updated", "1");
    } else {
      const { error } = await db.from("instructor_calendar_events").insert(values);
      if (error) throw error;
      back.searchParams.set("created", "1");
    }
    return NextResponse.redirect(back, 303);
  } catch {
    back.searchParams.set("error", "save-failed");
    return NextResponse.redirect(back, 303);
  }
}

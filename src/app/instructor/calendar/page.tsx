import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader } from "@/components/instructor/instructor-shell";
import { AcademicCalendar } from "@/components/calendar/AcademicCalendar";

export default async function InstructorCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; deleted?: string; updated?: string; error?: string; maintenance?: string }>;
}) {
  const { created, deleted, updated, error, maintenance } = await searchParams;
  const { db, profile } = await getInstructorData();

  const [{ data: courses, error: coursesError }, { data: assignments, error: assignmentsError }, { data: scheduled, error: eventsError }] = await Promise.all([
    db.from("courses").select("id,title").eq("instructor_id", profile.id),
    db.from("assignments").select("id,title,due_at,submission_opens_at,course_id")
      .eq("instructor_id", profile.id).eq("status", "published")
      .order("due_at", { ascending: true }).limit(300),
    db.from("instructor_calendar_events").select("id,title,description,event_type,course_id,starts_at,ends_at")
      .eq("instructor_id", profile.id).order("starts_at", { ascending: true }).limit(300),
  ]);

  const courseNames = new Map((courses ?? []).map(course => [course.id, course.title]));
  const events = [
    ...(assignments ?? []).flatMap(assignment => [
      ...(assignment.submission_opens_at ? [{
        id: `opening-${assignment.id}`,
        title: assignment.title,
        startAt: assignment.submission_opens_at,
        endAt: assignment.submission_opens_at,
        context: courseNames.get(assignment.course_id) ?? "Your course",
        kind: "Submissions open",
        source: "assignment" as const,
      }] : []),
      ...(assignment.due_at ? [{
        id: `deadline-${assignment.id}`,
        title: assignment.title,
        startAt: assignment.due_at,
        endAt: assignment.due_at,
        context: courseNames.get(assignment.course_id) ?? "Your course",
        kind: "Submission deadline",
        source: "assignment" as const,
      }] : []),
    ]),
    ...(scheduled ?? []).map(event => ({
      id: event.id,
      title: event.title,
      startAt: event.starts_at,
      endAt: event.ends_at,
      context: event.course_id ? courseNames.get(event.course_id) ?? "Course event" : "Personal schedule",
      kind: event.event_type.replaceAll("_", " "),
      description: event.description,
      source: "calendar" as const,
    })),
  ].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const loadError = coursesError || assignmentsError || eventsError;

  return <>
    <InstructorPageHeader eyebrow="Teaching schedule" title="Teaching calendar" description="Schedule teaching sessions and office hours, manage personal events, and track assignment opening times and submission deadlines." />
    {created && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Calendar event created.</p>}
    {deleted && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Calendar event deleted.</p>}
    {updated && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Calendar event updated.</p>}
    {maintenance && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Calendar changes are temporarily unavailable during maintenance.</p>}
    {error && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">The event could not be saved. Check the event details and try again.</p>}
    {loadError ? <p className="rounded-xl bg-amber-50 p-4 text-xs text-amber-800">Calendar data could not be loaded. Refresh or contact support if the issue continues.</p> :
      <AcademicCalendar events={events} courses={courses ?? []} emptyMessage="Your assignment windows, teaching sessions and personal events will appear here." />}
  </>;
}

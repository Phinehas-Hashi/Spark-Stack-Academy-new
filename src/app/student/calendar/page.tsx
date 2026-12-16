import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader } from "@/components/student/student-shell";
import { AcademicCalendar } from "@/components/calendar/AcademicCalendar";

export default async function CalendarPage() {
  const { db, profile } = await getStudentData();

  const { data: enrollments } = await db
    .from("enrollments")
    .select("course_id")
    .eq("student_id", profile.id)
    .in("status", ["active", "completed"]);

  const ids = (enrollments ?? []).map((item) => item.course_id);

  const { data: assignments, error } = ids.length
    ? await db
        .from("assignments")
        .select("id,title,due_at,course_id")
        .in("course_id", ids)
        .eq("status", "published")
        .not("due_at", "is", null)
        .order("due_at")
    : { data: [], error: null };

  const courseIds = [...new Set((assignments ?? []).map((item) => item.course_id))];

  const { data: courses } = courseIds.length
    ? await db.from("courses").select("id,title").in("id", courseIds)
    : { data: [] };

  const names = new Map((courses ?? []).map((course) => [course.id, course.title]));

  const events = (assignments ?? []).map((assignment) => ({
    id: assignment.id,
    title: assignment.title,
    startAt: assignment.due_at!,
    endAt: assignment.due_at!,
    context: names.get(assignment.course_id) ?? "Enrolled course",
    kind: "Assignment deadline",
    source: "assignment" as const,
  }));

  return (
    <>
      <StudentPageHeader
        eyebrow="Schedule"
        title="Learning calendar"
        description="Plan around assignment deadlines from your enrolled courses."
      />
      {error ? (
        <p className="mb-4 rounded-xl bg-amber-50 p-4 text-xs text-amber-800">
          Calendar data could not be loaded.
        </p>
      ) : (
        <AcademicCalendar
          events={events}
          courses={[]}
          allowEventManagement={false}
          emptyMessage="Assignment deadlines from your enrolled courses will appear here."
        />
      )}
      <p className="mt-4 text-[10px] leading-5 text-[#8b877d]">
        This calendar currently displays published assignment deadlines.
      </p>
    </>
  );
}

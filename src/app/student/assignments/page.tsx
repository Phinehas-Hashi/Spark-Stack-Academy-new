import Link from "next/link";
import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, EmptyState } from "@/components/student/student-shell";
import { createAssessmentAccessResolver } from "@/lib/student/assessment-access";

const formatEAT = (value: string) => new Date(value).toLocaleString("en-KE", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi",
});

export default async function AssignmentsPage() {
  const { db, profile } = await getStudentData();
  const { data: enrollments } = await db.from("enrollments").select("id,course_id")
    .eq("student_id", profile.id).in("status", ["active", "completed"]);
  const enrollmentByCourse = new Map((enrollments ?? []).map(item => [item.course_id, item.id]));
  const courseIds = [...enrollmentByCourse.keys()];

  const [{ data, error }, { data: submissions }] = courseIds.length ? await Promise.all([
    db.from("assignments").select("id,course_id,title,instructions,submission_opens_at,due_at,allow_late_submissions,max_score,lesson_id,module_id")
      .in("course_id", courseIds).eq("status", "published").order("due_at", { ascending: true }),
    db.from("assignment_submissions").select("assignment_id,status,score").eq("student_id", profile.id),
  ]) : [{ data: [], error: null }, { data: [] }];

  const linkedCourseIds = [...new Set((data ?? [])
    .filter(item => item.lesson_id || item.module_id)
    .map(item => item.course_id))];
  const resolvers = await Promise.all(linkedCourseIds.map(async courseId => {
    const enrollmentId = enrollmentByCourse.get(courseId);
    if (!enrollmentId) return [courseId, null] as const;
    const resolver = await createAssessmentAccessResolver(db, enrollmentId, courseId, true);
    return [courseId, resolver] as const;
  }));
  const resolverByCourse = new Map(resolvers);
  const visible = (data ?? []).filter(item => {
    if (!item.lesson_id && !item.module_id) return true;
    return resolverByCourse.get(item.course_id)?.(item.lesson_id, item.module_id) ?? false;
  });
  const subMap = new Map((submissions ?? []).map(item => [item.assignment_id, item]));
  const now = Date.now();

  return <>
    <StudentPageHeader eyebrow="Coursework" title="Assignments" description="View coursework, submission opening times, deadlines and submission status."/>
    <div className="space-y-3">{error ? <p className="text-xs text-amber-800">Assignments could not be loaded.</p> : !visible.length ? <EmptyState title="No assignments available" description="Published assignments from enrolled courses appear here."/> : visible.map(assignment => {
      const opensAt = assignment.submission_opens_at ? new Date(assignment.submission_opens_at).getTime() : null;
      const dueAt = assignment.due_at ? new Date(assignment.due_at).getTime() : null;
      const isNotOpen = opensAt !== null && now < opensAt;
      const isClosed = dueAt !== null && now > dueAt && !assignment.allow_late_submissions;
      const status = subMap.get(assignment.id)?.status ?? (isNotOpen ? "Not yet open" : isClosed ? "Closed" : "Open");
      return <article key={assignment.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-[#e9e4da] bg-white p-5 sm:flex-row sm:items-center">
        <div className="min-w-0"><h2 className="text-sm font-semibold">{assignment.title}</h2><p className="mt-1 line-clamp-2 text-xs text-[#77736b]">{assignment.instructions}</p>
          <div className="mt-2 space-y-1 text-[10px] text-[#9b7a3e]">
            <p>{assignment.submission_opens_at ? "Opens " + formatEAT(assignment.submission_opens_at) : "Opens immediately"}</p>
            <p>{assignment.due_at ? "Deadline " + formatEAT(assignment.due_at) : "No closing deadline"} · {assignment.max_score} points</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3"><span className="text-[10px] capitalize text-[#80602c]">{status}</span><Link href={"/student/assignment-details?assignmentId=" + assignment.id} className="rounded-lg bg-[#1b1b18] px-4 py-2.5 text-xs font-semibold text-white">Open</Link></div>
      </article>;
    })}</div>
  </>;
}

import { notFound } from "next/navigation";
import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, StudentPanel } from "@/components/student/student-shell";
import { canAccessLearningAssessment } from "@/lib/student/assessment-access";

const formatEAT = (value: string) => new Date(value).toLocaleString("en-KE", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi",
});

export default async function AssignmentDetailsPage({
  searchParams,
}: {
  searchParams: Promise<{ assignmentId?: string; error?: string; submitted?: string }>;
}) {
  const { assignmentId, error, submitted } = await searchParams;
  if (!assignmentId) notFound();
  const { db, profile } = await getStudentData();
  const { data: assignment } = await db.from("assignments")
    .select("id,course_id,title,instructions,submission_opens_at,due_at,allow_late_submissions,max_score,lesson_id,module_id")
    .eq("id", assignmentId).eq("status", "published").maybeSingle();
  if (!assignment) notFound();

  const { data: enrollment } = await db.from("enrollments").select("id")
    .eq("student_id", profile.id).eq("course_id", assignment.course_id)
    .in("status", ["active", "completed"]).maybeSingle();
  if (!enrollment) notFound();
  if ((assignment.lesson_id || assignment.module_id) &&
    !(await canAccessLearningAssessment(db, enrollment.id, assignment.course_id, assignment.lesson_id, assignment.module_id, true))) notFound();

  const { data: submission } = await db.from("assignment_submissions")
    .select("status,score,feedback,submitted_at")
    .eq("assignment_id", assignment.id).eq("student_id", profile.id).maybeSingle();

  const now = Date.now();
  const opensAt = assignment.submission_opens_at ? new Date(assignment.submission_opens_at).getTime() : null;
  const dueAt = assignment.due_at ? new Date(assignment.due_at).getTime() : null;
  const notYetOpen = opensAt !== null && now < opensAt;
  const pastDeadline = dueAt !== null && now > dueAt;
  const closed = pastDeadline && !assignment.allow_late_submissions;
  const canSubmit = !notYetOpen && !closed;
  const availability = notYetOpen
    ? "Submissions are not open yet."
    : closed
      ? "The submission window has closed. Late submissions are not accepted."
      : pastDeadline
        ? "The deadline has passed. Late submissions are still accepted and will be marked late."
        : "Submissions are currently open.";

  return <>
    <StudentPageHeader eyebrow="Coursework" title={assignment.title} description={assignment.instructions}/>
    <StudentPanel title="Submission">
      <div className="grid gap-3 rounded-xl bg-[#f8f6f1] p-4 text-xs sm:grid-cols-2">
        <p><b className="block text-[#514a3d]">Opens</b>{assignment.submission_opens_at ? formatEAT(assignment.submission_opens_at) : "Immediately"}</p>
        <p><b className="block text-[#514a3d]">Deadline</b>{assignment.due_at ? formatEAT(assignment.due_at) : "No closing time"}</p>
        <p><b className="block text-[#514a3d]">Late submissions</b>{assignment.allow_late_submissions ? "Allowed" : "Not accepted"}</p>
        <p><b className="block text-[#514a3d]">Maximum score</b>{assignment.max_score}</p>
      </div>
      <p className={"mt-4 rounded-lg p-3 text-xs " + (canSubmit ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800")}>{availability}</p>
      {submitted && <p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">Your assignment has been submitted.</p>}{error === "not-open" && <p role="alert" className="mt-3 text-xs text-amber-800">The submission window has not opened yet.</p>}
      {error === "closed" && <p role="alert" className="mt-3 text-xs text-amber-800">The deadline has passed and late submissions are disabled.</p>}
      {error === "maintenance" && <p role="alert" className="mt-3 text-xs text-amber-800">Submissions are temporarily paused during maintenance.</p>}
      {submission ? <div className="mt-4 rounded-xl border border-[#eee9df] p-4 text-xs">
        <p className="font-semibold capitalize">{submission.status}</p>
        <p className="mt-2">Submitted: {formatEAT(submission.submitted_at)}</p>
        <p className="mt-2">Score: {submission.score ?? "Not graded"}</p>
        {submission.feedback && <p className="mt-2">Feedback: {submission.feedback}</p>}
      </div> : canSubmit ? <form action="/api/student/assignments/submit" method="post" className="mt-4 space-y-3">
        <input type="hidden" name="assignmentId" value={assignment.id}/><input type="hidden" name="returnTo" value={"/student/assignment-details?assignmentId=" + assignment.id}/>
        <textarea name="submissionText" required minLength={5} maxLength={12000} rows={8} placeholder="Write your submission or include a link to your work..." className="w-full rounded-lg border border-[#e9e4da] p-3 text-sm"/>
        <button className="rounded-lg bg-[#1b1b18] px-5 py-3 text-xs font-semibold text-white">Submit assignment</button>
      </form> : null}
    </StudentPanel>
  </>;
}

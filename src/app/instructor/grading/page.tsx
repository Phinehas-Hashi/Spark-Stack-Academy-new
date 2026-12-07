import Link from "next/link";
import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader, InstructorPanel } from "@/components/instructor/instructor-shell";

type Search = { saved?: string; error?: string; status?: string; assignmentId?: string };

export default async function GradingPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { saved, error, status = "all", assignmentId = "" } = await searchParams;
  const { profile, db } = await getInstructorData();
  const { data: assignments } = await db.from("assignments")
    .select("id,title,max_score,course_id,due_at")
    .eq("instructor_id", profile.id)
    .order("created_at", { ascending: false });
  const ids = (assignments ?? []).map(item => item.id);
  const { data: submissions } = ids.length
    ? await db.from("assignment_submissions")
      .select("id,assignment_id,student_id,submission,submitted_at,score,feedback,status,graded_at")
      .in("assignment_id", ids)
      .order("submitted_at", { ascending: false })
    : { data: [] };
  const studentIds = [...new Set((submissions ?? []).map(item => item.student_id))];
  const { data: students } = studentIds.length
    ? await db.from("profiles").select("id,full_name,email").in("id", studentIds)
    : { data: [] };
  const people = new Map((students ?? []).map(item => [item.id, item]));
  const tasks = new Map((assignments ?? []).map(item => [item.id, item]));

  const all = submissions ?? [];
  const pending = all.filter(item => item.status === "submitted" || item.status === "late");
  const graded = all.filter(item => item.status === "graded" || item.status === "returned");
  const average = graded.length
    ? graded.reduce((sum, item) => sum + (Number(item.score ?? 0) / Math.max(1, Number(tasks.get(item.assignment_id)?.max_score ?? 100))) * 100, 0) / graded.length
    : 0;
  const filtered = all.filter(item =>
    (status === "all" || (status === "pending" ? item.status === "submitted" || item.status === "late" : status === "graded" ? item.status === "graded" || item.status === "returned" : item.status === status)) &&
    (!assignmentId || item.assignment_id === assignmentId)
  ).sort((a, b) => {
    const rank = (value: string) => value === "submitted" || value === "late" ? 0 : 1;
    return rank(a.status) - rank(b.status) || new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime();
  });

  return <>
    <InstructorPageHeader eyebrow="Assessment review" title="Grading desk" description="Review student work, return meaningful feedback and track assessment turnaround." />
    {saved && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Grade saved and learner notified.</p>}
    {error && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Grade could not be saved. Check the score and try again.</p>}
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ["Submissions", all.length, "All learner work received"],
        ["Awaiting review", pending.length, "Submitted or late"],
        ["Graded", graded.length, "Feedback returned"],
        ["Average score", graded.length ? average.toFixed(1) + "%" : "—", "Normalised against each assignment"],
      ].map(([label, value, note]) => <article key={String(label)} className="rounded-2xl border border-[#e5e0d6] bg-white p-4 shadow-[0_5px_22px_rgba(30,27,20,.035)]"><p className="text-[9px] font-extrabold uppercase tracking-[.16em] text-[#898377]">{label}</p><p className="mt-2 text-2xl font-bold text-[#20201d]">{value}</p><p className="mt-1 text-[10px] text-[#928c80]">{note}</p></article>)}
    </div>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <form method="get" action="/instructor/grading" className="flex flex-wrap gap-2">
        <select name="status" defaultValue={status} aria-label="Filter by grading status" className="rounded-lg border border-[#e8e3d9] bg-white px-3 py-2.5 text-xs">
          <option value="all">All submissions</option><option value="pending">Awaiting review</option><option value="graded">Graded</option><option value="late">Late submissions</option>
        </select>
        <select name="assignmentId" defaultValue={assignmentId} aria-label="Filter by assignment" className="max-w-[240px] rounded-lg border border-[#e8e3d9] bg-white px-3 py-2.5 text-xs">
          <option value="">All assignments</option>{(assignments ?? []).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        <button className="rounded-lg bg-[#1b1b18] px-4 py-2.5 text-xs font-bold text-white">Apply filters</button>
        <Link href="/instructor/grading" className="rounded-lg border border-[#e8e3d9] px-4 py-2.5 text-xs font-semibold text-[#5f5a50]">Reset</Link>
      </form>
      <Link href="/instructor/analytics" className="text-xs font-bold text-[#88672f]">Open learning analytics ↗</Link>
    </div>
    <div className="space-y-4">
      {filtered.length ? filtered.map(submission => {
        const assignment = tasks.get(submission.assignment_id);
        const student = people.get(submission.student_id);
        const answer = (submission.submission as { text?: string } | null)?.text ?? JSON.stringify(submission.submission);
        const isPending = submission.status === "submitted" || submission.status === "late";
        return <InstructorPanel key={submission.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h3 className="text-sm font-bold">{assignment?.title || "Assignment"}</h3><p className="mt-1 text-[10px] text-[#898377]">{student?.full_name || "Student"} · {student?.email || ""} · {new Date(submission.submitted_at).toLocaleString("en-KE")}</p></div>
            <span className={"rounded-full px-3 py-1 text-[9px] font-bold capitalize " + (isPending ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800")}>{submission.status}</span>
          </div>
          <div className="my-4 whitespace-pre-wrap rounded-xl bg-[#f7f6f2] p-4 text-xs leading-6 text-[#555148]">{answer}</div>
          <form action="/api/instructor/grading" method="post" className="grid gap-3 sm:grid-cols-[130px_minmax(0,1fr)_auto]">
            <input type="hidden" name="submissionId" value={submission.id} />
            <label className="text-[10px] font-bold">Score / {assignment?.max_score ?? 100}<input name="score" type="number" min="0" max={assignment?.max_score ?? 100} step="0.5" required defaultValue={submission.score ?? ""} className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
            <label className="text-[10px] font-bold">Feedback<textarea name="feedback" rows={3} maxLength={4000} defaultValue={submission.feedback ?? ""} placeholder="Explain what was done well and what the learner should improve…" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
            <button className="self-end rounded-lg bg-[#1b1b18] px-4 py-3 text-xs font-bold text-white">{submission.score === null ? "Save grade" : "Update grade"}</button>
          </form>
          {submission.graded_at && <p className="mt-3 text-[9px] text-[#999286]">Last graded {new Date(submission.graded_at).toLocaleString("en-KE")}</p>}
        </InstructorPanel>;
      }) : <InstructorPanel title="No matching submissions"><p className="text-xs text-[#898377]">Submissions will appear here when learners submit their work. Adjust the filters to see other records.</p></InstructorPanel>}
    </div>
  </>;
}

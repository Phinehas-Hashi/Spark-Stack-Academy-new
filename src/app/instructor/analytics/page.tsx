import Link from "next/link";
import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader, InstructorPanel } from "@/components/instructor/instructor-shell";

export default async function InstructorAnalyticsPage() {
  const { profile, db } = await getInstructorData();
  const { data: courses } = await db.from("courses").select("id,title,status").eq("instructor_id", profile.id).order("created_at", { ascending: false });
  const courseIds = (courses ?? []).map(item => item.id);
  const [{ data: enrollments }, { data: assignments }, { data: quizzes }] = await Promise.all([
    courseIds.length ? db.from("enrollments").select("id,course_id,student_id,status").in("course_id", courseIds) : Promise.resolve({ data: [] }),
    db.from("assignments").select("id,course_id,title,max_score,status").eq("instructor_id", profile.id),
    db.from("quizzes").select("id,course_id,title,status").eq("instructor_id", profile.id),
  ]);
  const assignmentIds = (assignments ?? []).map(item => item.id);
  const quizIds = (quizzes ?? []).map(item => item.id);
  const [{ data: submissions }, { data: attempts }] = await Promise.all([
    assignmentIds.length ? db.from("assignment_submissions").select("id,assignment_id,score,status,student_id").in("assignment_id", assignmentIds) : Promise.resolve({ data: [] }),
    quizIds.length ? db.from("quiz_attempts").select("id,quiz_id,score,passed,student_id").in("quiz_id", quizIds) : Promise.resolve({ data: [] }),
  ]);

  const allSubmissions = submissions ?? [];
  const graded = allSubmissions.filter(item => item.score !== null);
  const pending = allSubmissions.filter(item => item.status === "submitted" || item.status === "late");
  const averageAssignment = graded.length ? graded.reduce((sum, item) => {
    const max = Number((assignments ?? []).find(a => a.id === item.assignment_id)?.max_score ?? 100);
    return sum + Number(item.score ?? 0) / Math.max(1, max) * 100;
  }, 0) / graded.length : null;
  const allAttempts = attempts ?? [];
  const passed = allAttempts.filter(item => item.passed === true).length;
  const passRate = allAttempts.length ? passed / allAttempts.length * 100 : null;
  const learners = new Set((enrollments ?? []).map(item => item.student_id)).size;

  const rows = (courses ?? []).map(course => {
    const courseAssignments = (assignments ?? []).filter(item => item.course_id === course.id);
    const courseAssignmentIds = new Set(courseAssignments.map(item => item.id));
    const courseSubmissions = allSubmissions.filter(item => courseAssignmentIds.has(item.assignment_id));
    const courseGraded = courseSubmissions.filter(item => item.score !== null);
    const courseAverage = courseGraded.length ? courseGraded.reduce((sum, item) => {
      const max = Number(courseAssignments.find(a => a.id === item.assignment_id)?.max_score ?? 100);
      return sum + Number(item.score ?? 0) / Math.max(1, max) * 100;
    }, 0) / courseGraded.length : null;
    const courseQuizzes = (quizzes ?? []).filter(item => item.course_id === course.id);
    const courseQuizIds = new Set(courseQuizzes.map(item => item.id));
    const courseAttempts = allAttempts.filter(item => courseQuizIds.has(item.quiz_id));
    const coursePassRate = courseAttempts.length ? courseAttempts.filter(item => item.passed === true).length / courseAttempts.length * 100 : null;
    return {
      ...course,
      learners: (enrollments ?? []).filter(item => item.course_id === course.id).length,
      assignments: courseAssignments.length,
      submissions: courseSubmissions.length,
      pending: courseSubmissions.filter(item => item.status === "submitted" || item.status === "late").length,
      average: courseAverage,
      quizCount: courseQuizzes.length,
      quizAttempts: courseAttempts.length,
      passRate: coursePassRate,
    };
  });

  const stats = [
    ["Learner enrolments", learners, "Across your course portfolio"],
    ["Assignment submissions", allSubmissions.length, pending.length + " awaiting review"],
    ["Average assignment score", averageAssignment === null ? "—" : averageAssignment.toFixed(1) + "%", "Normalised by assignment maximum"],
    ["Quiz pass rate", passRate === null ? "—" : passRate.toFixed(1) + "%", allAttempts.length + " quiz attempts recorded"],
  ];

  return <>
    <InstructorPageHeader eyebrow="Teaching insights" title="Learning analytics" description="Monitor learner participation, assignment outcomes and quiz performance across your courses." />
    <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(([label, value, note]) => <article key={String(label)} className="rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_5px_22px_rgba(30,27,20,.035)]"><p className="text-[9px] font-extrabold uppercase tracking-[.16em] text-[#898377]">{label}</p><p className="mt-3 text-2xl font-bold text-[#20201d]">{value}</p><p className="mt-1 text-[10px] text-[#928c80]">{note}</p></article>)}
    </div>
    <div className="mb-6 flex flex-wrap gap-3">
      <Link href="/instructor/grading" className="rounded-lg bg-[#1b1b18] px-4 py-3 text-xs font-bold text-white">Open grading desk</Link>
      <Link href="/instructor/assignments" className="rounded-lg border border-[#e8e3d9] bg-white px-4 py-3 text-xs font-semibold text-[#5f5a50]">Manage assignments</Link>
      <Link href="/instructor/quizzes" className="rounded-lg border border-[#e8e3d9] bg-white px-4 py-3 text-xs font-semibold text-[#5f5a50]">Manage quizzes</Link>
    </div>
    <InstructorPanel title="Course performance">
      {rows.length ? <div className="space-y-4">{rows.map(course => <article key={course.id} className="rounded-xl border border-[#eeeae2] p-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-bold">{course.title}</h3><p className="mt-1 text-[10px] capitalize text-[#898377]">{course.status}</p></div><span className="rounded-full bg-[#f6f1e7] px-3 py-1 text-[9px] font-bold text-[#8b6a31]">{course.learners} enrolments</span></div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><p className="text-[9px] uppercase tracking-wide text-[#928c80]">Assignments</p><p className="mt-1 text-lg font-bold">{course.assignments}</p></div>
          <div><p className="text-[9px] uppercase tracking-wide text-[#928c80]">Submissions</p><p className="mt-1 text-lg font-bold">{course.submissions}</p><p className="text-[9px] text-[#928c80]">{course.pending} pending</p></div>
          <div><p className="text-[9px] uppercase tracking-wide text-[#928c80]">Average score</p><p className="mt-1 text-lg font-bold">{course.average === null ? "—" : course.average.toFixed(1) + "%"}</p></div>
          <div><p className="text-[9px] uppercase tracking-wide text-[#928c80]">Quiz pass rate</p><p className="mt-1 text-lg font-bold">{course.passRate === null ? "—" : course.passRate.toFixed(1) + "%"}</p><p className="text-[9px] text-[#928c80]">{course.quizAttempts} attempts</p></div>
        </div>
        {course.average !== null && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#f0ede6]"><div className="h-full rounded-full bg-[#c9aa6b]" style={{ width: Math.max(0, Math.min(100, course.average)) + "%" }} /></div>}
      </article>)}</div> : <p className="text-xs text-[#898377]">Course analytics will appear after you create courses and learners begin enrolling.</p>}
    </InstructorPanel>
    <p className="mt-4 text-[10px] leading-5 text-[#928c80]">Analytics are calculated from recorded enrolments, submitted work and quiz attempts. They do not include estimated or unverified activity.</p>
  </>;
}

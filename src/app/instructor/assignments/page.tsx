import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader, InstructorPanel } from "@/components/instructor/instructor-shell";
import { InstructorCreateDrawer } from "@/components/instructor/InstructorCreateDrawer";

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ created?: string; published?: string; error?: string; maintenance?: string }> }) {
  const { created, published, error, maintenance } = await searchParams;
  const { profile, db } = await getInstructorData();
  const { data: courses } = await db.from("courses").select("id,title").eq("instructor_id", profile.id);
  const courseIds = (courses ?? []).map(course => course.id);
  const [{ data: assignments }, { data: lessons }, { data: modules }] = await Promise.all([
    db.from("assignments").select("id,course_id,lesson_id,module_id,title,submission_opens_at,due_at,allow_late_submissions,max_score,status")
      .eq("instructor_id", profile.id).order("created_at", { ascending: false }),
    courseIds.length ? db.from("course_lessons").select("id,course_id,module_id,title,position")
      .in("course_id", courseIds).order("position") : Promise.resolve({ data: [] }),
    courseIds.length ? db.from("course_modules").select("id,course_id,title,position")
      .in("course_id", courseIds).order("position") : Promise.resolve({ data: [] }),
  ]);
  const courseNames = new Map((courses ?? []).map(course => [course.id, course.title]));
  const lessonNames = new Map((lessons ?? []).map(lesson => [lesson.id, lesson.title]));
  const moduleNames = new Map((modules ?? []).map(module => [module.id, module.title]));

  return <>
    <InstructorPageHeader eyebrow="Assessment studio" title="Assignments" description="Set submission opening and closing times, save drafts, publish coursework and review learner submissions." />
    {created && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Assignment saved as a draft.</p>}
    {published && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Assignment published and visible to enrolled learners.</p>}
    {error && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Assignment could not be saved. Check the course, schedule and assessment details.</p>}
    {maintenance && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Publishing is temporarily unavailable during maintenance.</p>}
    <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
      <InstructorPanel title="Assignment register">
        {assignments?.length ? <div className="space-y-3">{assignments.map(assignment => <article key={assignment.id} className="rounded-xl border border-[#eeeae2] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-sm font-bold">{assignment.title}</h3><span className="rounded-full bg-[#f6f1e7] px-2.5 py-1 text-[10px] capitalize text-[#8b6a31]">{assignment.status}</span></div>
          <p className="mt-1 text-[10px] text-[#898377]">{courseNames.get(assignment.course_id) || "Course"} · {assignment.lesson_id ? "Lesson: " + (lessonNames.get(assignment.lesson_id) || "Linked lesson") : assignment.module_id ? "Module: " + (moduleNames.get(assignment.module_id) || "Linked module") : "Course-wide"} · Max score {assignment.max_score}</p>
          <div className="mt-3 grid gap-2 rounded-lg bg-[#faf8f3] p-3 text-[10px] text-[#716b60] sm:grid-cols-2">
            <p><b className="block text-[#514a3d]">Submissions open</b>{assignment.submission_opens_at ? new Date(assignment.submission_opens_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" }) : "Immediately"}</p>
            <p><b className="block text-[#514a3d]">Submission deadline</b>{assignment.due_at ? new Date(assignment.due_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" }) : "No closing time"}</p>
            <p className="sm:col-span-2"><b className="text-[#514a3d]">Late submissions:</b> {assignment.allow_late_submissions ? "Allowed and marked late" : "Not accepted after deadline"}</p>
          </div>
          {assignment.status === "draft" && <form action="/api/instructor/assignments" method="post" className="mt-3"><input type="hidden" name="assignmentId" value={assignment.id} /><input type="hidden" name="action" value="publish" /><button className="rounded-lg bg-[#d7b66f] px-3 py-2 text-[10px] font-bold text-[#211b10]">Publish assignment</button></form>}
        </article>)}</div> : <p className="text-xs text-[#898377]">No assignments created.</p>}
      </InstructorPanel>
      <InstructorCreateDrawer title="Create an assignment" description="Choose when learners can begin submitting and when submissions close. Times are interpreted in East Africa Time (EAT)." triggerLabel="Create assignment">
        <form action="/api/instructor/assignments" method="post" className="space-y-3">
          <label className="block text-[11px] font-semibold">Course<select name="courseId" required className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="">Select course</option>{courses?.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
          <label className="block text-[11px] font-semibold">Module<select name="moduleId" required className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="">Select the module for this assignment</option>{modules?.map(module => <option key={module.id} value={module.id}>{courseNames.get(module.course_id)} — {module.title}</option>)}</select></label>
          <label className="block text-[11px] font-semibold">Lesson (optional)<select name="lessonId" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="">No specific lesson</option>{lessons?.map(lesson => <option key={lesson.id} value={lesson.id}>{courseNames.get(lesson.course_id)} — {lesson.title}</option>)}</select></label>
          <label className="block text-[11px] font-semibold">Title<input name="title" required minLength={3} maxLength={120} className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
          <label className="block text-[11px] font-semibold">Instructions<textarea name="instructions" required minLength={10} maxLength={5000} rows={5} className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
          <div className="space-y-2 rounded-xl border border-[#eee8dc] p-3">
            <p className="text-[10px] font-extrabold uppercase tracking-[.15em] text-[#94743c]">Submission schedule · EAT</p>
            <label className="block text-[11px] font-semibold">Submissions open on<input name="opensAt" type="datetime-local" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs" /></label>
            <label className="block text-[11px] font-semibold">Submission deadline / closing time<input name="dueAt" type="datetime-local" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs" /></label>
            <label className="flex items-start gap-2 text-[10px] leading-5 text-[#716b60]"><input type="checkbox" name="allowLateSubmissions" value="true" defaultChecked className="mt-1 accent-[#a17b39]" /><span>Allow late submissions after the deadline. Late work will be marked accordingly.</span></label>
            <p className="text-[9px] text-[#9a9386]">Leave the opening time blank to open immediately. Leave the deadline blank for no closing time.</p>
          </div>
          <div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-semibold">Max score<input name="maxScore" type="number" min="1" max="1000" defaultValue="100" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs" /></label><div/></div>
          <div className="grid grid-cols-2 gap-2"><button name="action" value="save" className="rounded-lg border border-[#d7b66f] px-4 py-3 text-xs font-bold text-[#80602c]">Save draft</button><button name="action" value="publish" className="rounded-lg bg-[#d7b66f] px-4 py-3 text-xs font-extrabold text-[#211b10]">Publish now</button></div>
        </form>
      </InstructorCreateDrawer>
    </div>
  </>;
}

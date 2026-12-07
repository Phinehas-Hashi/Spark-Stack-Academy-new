import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader, InstructorPanel } from "@/components/instructor/instructor-shell";
import { InstructorCreateDrawer } from "@/components/instructor/InstructorCreateDrawer";

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ created?: string; published?: string; error?: string; maintenance?: string }> }) {
  const { created, published, error, maintenance } = await searchParams;
  const { profile, db } = await getInstructorData();
  const [{ data: courses }, { data: assignments }, { data: lessons }, { data: modules }] = await Promise.all([
    db.from("courses").select("id,title").eq("instructor_id", profile.id),
    db.from("assignments").select("id,course_id,lesson_id,module_id,title,due_at,max_score,status").eq("instructor_id", profile.id).order("created_at", { ascending: false }),
    db.from("course_lessons").select("id,course_id,module_id,title,position").order("position"),
    db.from("course_modules").select("id,course_id,title,position").order("position"),
  ]);
  const courseNames = new Map((courses ?? []).map(c => [c.id, c.title]));
  const lessonNames = new Map((lessons ?? []).map(l => [l.id, l.title]));
  const moduleNames = new Map((modules ?? []).map(m => [m.id, m.title]));
  const lessonsByCourse = new Map<string, typeof lessons>();
  for (const lesson of lessons ?? []) lessonsByCourse.set(lesson.course_id, [...(lessonsByCourse.get(lesson.course_id) ?? []), lesson]);
  const modulesByCourse = new Map<string, typeof modules>();
  for (const module of modules ?? []) modulesByCourse.set(module.course_id, [...(modulesByCourse.get(module.course_id) ?? []), module]);

  return <>
    <InstructorPageHeader eyebrow="Assessment studio" title="Assignments" description="Create coursework, save drafts, publish when ready and review student submissions." />
    {created && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Assignment saved as a draft.</p>}
    {published && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Assignment published and visible to enrolled learners.</p>}
    {error && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Assignment could not be saved. Check the course and assessment details.</p>}
    {maintenance && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Publishing is temporarily unavailable during maintenance.</p>}
    <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
      <InstructorPanel title="Assignment register">
        {assignments?.length ? <div className="space-y-3">{assignments.map(a => <article key={a.id} className="rounded-xl border border-[#eeeae2] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-sm font-bold">{a.title}</h3><span className="rounded-full bg-[#f6f1e7] px-2.5 py-1 text-[10px] capitalize text-[#8b6a31]">{a.status}</span></div>
          <p className="mt-1 text-[10px] text-[#898377]">{courseNames.get(a.course_id) || "Course"} · {a.lesson_id ? "Lesson: " + (lessonNames.get(a.lesson_id) || "Linked lesson") : a.module_id ? "Module: " + (moduleNames.get(a.module_id) || "Linked module") : "Course-wide"} · Max score {a.max_score} · Due {a.due_at ? new Date(a.due_at).toLocaleString("en-KE") : "No deadline"}</p>
          {a.status === "draft" && <form action="/api/instructor/assignments" method="post" className="mt-3"><input type="hidden" name="assignmentId" value={a.id} /><input type="hidden" name="action" value="publish" /><button className="rounded-lg bg-[#d7b66f] px-3 py-2 text-[10px] font-bold text-[#211b10]">Publish assignment</button></form>}
        </article>)}</div> : <p className="text-xs text-[#898377]">No assignments created.</p>}
      </InstructorPanel>
      <InstructorCreateDrawer title="Create an assignment" description="Save a draft for review or publish it immediately. Link it to a lesson, module or the whole course." triggerLabel="Create assignment">
        <form action="/api/instructor/assignments" method="post" className="space-y-3">
          <label className="block text-[11px] font-semibold">Course<select name="courseId" required className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="">Select course</option>{courses?.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
          <label className="block text-[11px] font-semibold">Module (optional)<select name="moduleId" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="">Course-wide / choose lesson below</option>{modules?.map(m => <option key={m.id} value={m.id}>{courseNames.get(m.course_id)} — {m.title}</option>)}</select></label>
          <label className="block text-[11px] font-semibold">Lesson (optional)<select name="lessonId" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="">No specific lesson</option>{lessons?.map(l => <option key={l.id} value={l.id}>{courseNames.get(l.course_id)} — {l.title}</option>)}</select></label>
          <label className="block text-[11px] font-semibold">Title<input name="title" required minLength={3} maxLength={120} className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
          <label className="block text-[11px] font-semibold">Instructions<textarea name="instructions" required minLength={10} maxLength={5000} rows={5} className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
          <div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-semibold">Due date<input name="dueAt" type="datetime-local" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs" /></label><label className="text-[11px] font-semibold">Max score<input name="maxScore" type="number" min="1" max="1000" defaultValue="100" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs" /></label></div>
          <div className="grid grid-cols-2 gap-2"><button name="action" value="save" className="rounded-lg border border-[#d7b66f] px-4 py-3 text-xs font-bold text-[#80602c]">Save draft</button><button name="action" value="publish" className="rounded-lg bg-[#d7b66f] px-4 py-3 text-xs font-extrabold text-[#211b10]">Publish now</button></div>
        </form>
      </InstructorCreateDrawer>
    </div>
  </>;
}
import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader, InstructorPanel } from "@/components/instructor/instructor-shell";

export default async function QuizzesPage({ searchParams }: { searchParams: Promise<{ created?: string; error?: string; maintenance?: string }> }) {
  const { created, error, maintenance } = await searchParams;
  const { profile, db } = await getInstructorData();
  const [{ data: courses }, { data: quizzes }, { data: lessons }, { data: modules }] = await Promise.all([
    db.from("courses").select("id,title").eq("instructor_id", profile.id),
    db.from("quizzes").select("id,title,course_id,lesson_id,module_id,pass_mark,attempts_allowed,status,is_paid,pricing_key").eq("instructor_id", profile.id).order("created_at", { ascending: false }),
    db.from("course_lessons").select("id,course_id,title").order("position"),
    db.from("course_modules").select("id,course_id,title").order("position"),
  ]);
  const courseNames = new Map((courses ?? []).map(c => [c.id, c.title]));
  const lessonNames = new Map((lessons ?? []).map(l => [l.id, l.title]));
  const moduleNames = new Map((modules ?? []).map(m => [m.id, m.title]));
  return <>
    <InstructorPageHeader eyebrow="Assessment studio" title="Quizzes" description="Build multi-question knowledge checks, save drafts and publish them into a course or lesson." />
    {created && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Quiz draft created. Review it in the library and publish when ready.</p>}
    {error && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Quiz could not be saved. Check that each added question has four options and one correct answer.</p>}
    {maintenance && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Quiz creation is temporarily unavailable during maintenance.</p>}
    <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
      <InstructorPanel title="Quiz library">
        {quizzes?.length ? <div className="space-y-3">{quizzes.map(q => <article key={q.id} className="rounded-xl border border-[#eeeae2] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-sm font-bold">{q.title}</h3><span className="rounded-full bg-[#f6f1e7] px-2.5 py-1 text-[10px] capitalize text-[#8b6a31]">{q.status}</span></div>
          <p className="mt-1 text-[10px] text-[#898377]">{courseNames.get(q.course_id) || "Course"} · {q.lesson_id ? "Lesson: " + (lessonNames.get(q.lesson_id) || "Linked lesson") : q.module_id ? "Module: " + (moduleNames.get(q.module_id) || "Linked module") : "Course-wide"} · Pass {q.pass_mark}% · {q.attempts_allowed} attempt(s) · {q.is_paid ? "Paid assessment" : "Free practice"}</p>
          {q.status === "draft" && <form action="/api/instructor/quizzes/publish" method="post" className="mt-3"><input type="hidden" name="quizId" value={q.id} /><button className="rounded-lg bg-[#d7b66f] px-3 py-2 text-[10px] font-bold text-[#211b10]">Publish quiz</button></form>}
        </article>)}</div> : <p className="text-xs text-[#898377]">No quizzes created.</p>}
      </InstructorPanel>
      <InstructorPanel title="Create a quiz">
        <form action="/api/instructor/quizzes" method="post" className="space-y-3">
          <label className="block text-[11px] font-semibold">Course<select name="courseId" required className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="">Select course</option>{courses?.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
          <label className="block text-[11px] font-semibold">Module (optional)<select name="moduleId" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="">Course-wide / choose lesson below</option>{modules?.map(m => <option key={m.id} value={m.id}>{courseNames.get(m.course_id)} — {m.title}</option>)}</select></label>
          <label className="block text-[11px] font-semibold">Lesson (optional)<select name="lessonId" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="">No specific lesson</option>{lessons?.map(l => <option key={l.id} value={l.id}>{courseNames.get(l.course_id)} — {l.title}</option>)}</select></label>
          <label className="block text-[11px] font-semibold">Quiz title<input name="title" required minLength={3} maxLength={120} className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
          <label className="block text-[11px] font-semibold">Assessment access<select name="pricingKey" defaultValue="free" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs"><option value="free">Free practice quiz</option><option value="assessment_standard">Paid assessment — Founder standard fee</option><option value="examination_proctored">Proctored examination — Founder fee</option></select></label>
          <label className="block text-[11px] font-semibold">Instructions<textarea name="instructions" rows={2} maxLength={1500} className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
          <div className="max-h-[420px] space-y-4 overflow-y-auto pr-1">{Array.from({ length: 8 }, (_, index) => index + 1).map(n => <fieldset key={n} className="rounded-xl border border-[#eeeae2] p-3">
            <legend className="px-1 text-[11px] font-bold">Question {n}{n === 1 ? " (required)" : " (optional)"}</legend>
            <label className="block text-[10px] font-semibold">Question text<textarea name={"question" + n} required={n === 1} minLength={5} maxLength={1000} rows={2} className="mt-1 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs font-normal" /></label>
            <div className="mt-2 grid grid-cols-2 gap-2">{[1, 2, 3, 4].map(option => <label key={option} className="text-[10px] font-semibold">Option {option}<input name={"q" + n + "option" + option} maxLength={300} required={n === 1} className="mt-1 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs font-normal" /></label>)}</div>
            <label className="mt-2 block text-[10px] font-semibold">Correct option<select name={"q" + n + "correct"} defaultValue="1" className="mt-1 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs">{[1, 2, 3, 4].map(option => <option key={option} value={option}>Option {option}</option>)}</select></label>
          </fieldset>)}</div>
          <div className="grid grid-cols-2 gap-2"><label className="text-[10px] font-semibold">Pass mark %<input name="passMark" type="number" min="0" max="100" defaultValue="50" className="mt-1 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs" /></label><label className="text-[10px] font-semibold">Attempts<input name="attempts" type="number" min="1" max="10" defaultValue="2" className="mt-1 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs" /></label></div>
          <p className="text-[10px] leading-4 text-[#918b80]">Add up to eight single-choice questions. Empty optional question slots are ignored. Each question is worth one point.</p>
          <button className="w-full rounded-lg bg-[#d7b66f] px-4 py-3 text-xs font-extrabold text-[#211b10]">Create quiz draft</button>
        </form>
      </InstructorPanel>
    </div>
  </>;
}
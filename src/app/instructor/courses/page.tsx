import Link from "next/link";
import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader, InstructorPanel } from "@/components/instructor/instructor-shell";

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ created?: string; error?: string }> }) {
  const { created, error } = await searchParams;
  const { profile, db } = await getInstructorData();
  const { data: courses } = await db.from("courses")
    .select("id,title,description,level,delivery_mode,price_kes,status")
    .eq("instructor_id", profile.id)
    .order("created_at", { ascending: false });

  return <>
    <InstructorPageHeader eyebrow="Course studio" title="My courses" description="Create and manage courses connected to the student marketplace." />
    {created && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Course draft created.</p>}
    {error && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Course could not be created. Check the details and price.</p>}
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <InstructorPanel title="Course portfolio">
        {courses?.length ? <div className="space-y-3">
          {courses.map(course => <article key={course.id} className="rounded-xl border border-[#eeeae2] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><h3 className="text-sm font-bold">{course.title}</h3><p className="mt-1 text-xs text-[#898377]">{course.level || "Level not set"} · {course.delivery_mode || "Delivery not set"}</p></div>
              <span className="rounded-full bg-[#f4f0e6] px-3 py-1 text-[9px] font-bold capitalize text-[#8b6a31]">{course.status}</span>
            </div>
            <p className="mt-3 text-xs text-[#77736b]">{course.description}</p>
            <p className="mt-3 text-xs font-bold">Instructor price · KSh {Number(course.price_kes).toLocaleString("en-KE")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={"/instructor/course-content?courseId=" + course.id} className="rounded-lg border border-[#e8e3d9] px-3 py-2 text-[10px] font-bold">Modules & lessons</Link>
              {course.status === "draft" && <form action="/api/instructor/courses/publish" method="post"><input type="hidden" name="courseId" value={course.id} /><button className="rounded-lg bg-[#d7b66f] px-3 py-2 text-[10px] font-bold text-[#211b10]">Submit course</button></form>}
            </div>
          </article>)}
        </div> : <p className="text-xs text-[#898377]">Your course portfolio is empty.</p>}
      </InstructorPanel>
      <InstructorPanel title="Create a course">
        <form action="/api/instructor/courses" method="post" className="space-y-3">
          <label className="block text-[11px] font-semibold">Course title<input name="title" required minLength={4} maxLength={120} className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
          <label className="block text-[11px] font-semibold">Description<textarea name="description" required minLength={20} maxLength={5000} rows={4} className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-semibold">Level<select name="level" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs"><option>Beginner</option><option>Intermediate</option><option>Professional</option></select></label>
            <label className="text-[11px] font-semibold">Delivery<select name="deliveryMode" className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-2.5 text-xs"><option value="recorded">Recorded</option><option value="hybrid">Hybrid</option></select></label>
          </div>
          <label className="block text-[11px] font-semibold">Your course price (KSh)<input name="priceKes" type="number" min="0" max="10000000" step="0.01" defaultValue="0" required className="mt-1.5 w-full rounded-lg border border-[#e8e3d9] p-3 text-xs font-normal" /></label>
          <p className="rounded-lg bg-[#f7f5ef] p-3 text-[10px] leading-4 text-[#776b53]">You set your course price. For eligible marketplace sales, Spark Stack retains 30% and you receive 70%. The final commissionable amount is shown in your earnings ledger.</p>
          <button className="w-full rounded-lg bg-[#d7b66f] px-4 py-3 text-xs font-extrabold text-[#211b10]">Create course draft</button>
        </form>
      </InstructorPanel>
    </div>
  </>;
}

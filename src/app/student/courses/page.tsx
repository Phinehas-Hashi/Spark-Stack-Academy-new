import Link from "next/link";
import { Search, BookOpen, ArrowUpRight } from "lucide-react";
import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, EmptyState } from "@/components/student/student-shell";
import { getProfilesSparkVerification, getInstitutionSparkVerification } from "@/lib/verification/read";
import { isSparkVerifiedPlusActive } from "@/lib/verification/types";
import { SparkVerifiedBadge } from "@/components/verification/SparkVerifiedBadge";

export default async function StudentCoursesPage({ searchParams }: { searchParams: Promise<{ q?: string; level?: string }> }) {
  const params = await searchParams;
  const q = (params.q ?? "").trim().replace(/[,%_]/g, "").slice(0, 80);
  const level = params.level ?? "";
  const { db, profile } = await getStudentData();
  let query = db.from("courses")
    .select("id,title,description,level,delivery_mode,price_kes,published_at,instructor_id,institution_id")
    .eq("status", "published").order("published_at", { ascending: false });
  if (q) query = query.ilike("title", "%" + q + "%");
  if (["Beginner", "Intermediate", "Professional"].includes(level)) query = query.eq("level", level);

  const [cr, er] = await Promise.all([
    query,
    db.from("enrollments").select("course_id,status").eq("student_id", profile.id),
  ]);
  const enrolled = new Map((er.data ?? []).map(row => [row.course_id, row.status]));
  const courses = cr.data ?? [];
  const instructorIds = [...new Set(courses.flatMap(course => course.instructor_id ? [course.instructor_id] : []))];
  const institutionIds = [...new Set(courses.flatMap(course => course.institution_id ? [course.institution_id] : []))];
  const [verification, institutionVerificationEntries] = await Promise.all([
    getProfilesSparkVerification(instructorIds, "instructor"),
    Promise.all(institutionIds.map(async id => [id, await getInstitutionSparkVerification(id)] as const)),
  ]);
  const institutionVerification = new Map(institutionVerificationEntries.flatMap(([id, state]) => state ? [[id, state] as const] : []));
  // Plus placement only reorders the already-filtered catalogue; it never bypasses search or level filters.
  const rankedCourses = courses.map((course, index) => ({ course, index }))
    .sort((a, b) => {
      const aInstructor = a.course.instructor_id ? verification.get(a.course.instructor_id) : undefined;
      const bInstructor = b.course.instructor_id ? verification.get(b.course.instructor_id) : undefined;
      const aInstitution = a.course.institution_id ? institutionVerification.get(a.course.institution_id) : undefined;
      const bInstitution = b.course.institution_id ? institutionVerification.get(b.course.institution_id) : undefined;
      const aPlus = !!((aInstructor && isSparkVerifiedPlusActive(aInstructor)) || (aInstitution && isSparkVerifiedPlusActive(aInstitution)));
      const bPlus = !!((bInstructor && isSparkVerifiedPlusActive(bInstructor)) || (bInstitution && isSparkVerifiedPlusActive(bInstitution)));
      return Number(bPlus) - Number(aPlus) || a.index - b.index;
    }).map(item => item.course);

  return <>
    <StudentPageHeader eyebrow="Course discovery" title="Explore courses" description="Discover practical learning paths published by Academy instructors." />
    <form className="mb-5 flex flex-col gap-2 rounded-xl border border-[#e9e4da] bg-white p-3 sm:flex-row">
      <label className="flex min-w-0 flex-1 items-center gap-2 px-2"><Search size={15} className="shrink-0 text-[#9b7a3e]" /><input name="q" defaultValue={q} placeholder="Search courses by title..." className="w-full bg-transparent py-2 text-xs outline-none" /></label>
      <select name="level" defaultValue={level} className="rounded-lg border border-[#eee9df] bg-white px-3 py-2 text-xs"><option value="">All levels</option><option>Beginner</option><option>Intermediate</option><option>Professional</option></select>
      <button className="rounded-lg bg-[#1b1b18] px-5 py-2.5 text-xs font-semibold text-white">Search</button>
    </form>
    <p className="mb-4 text-[10px] text-[#969086]">{courses.length} published course(s)</p>
    {cr.error || er.error
      ? <p className="rounded-xl bg-amber-50 p-4 text-xs text-amber-800">Course catalogue could not be loaded.</p>
      : !courses.length
        ? <EmptyState title="No matching courses" description="Try another search or clear the level filter." />
        : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rankedCourses.map(course => {
            const instructorVerification = course.instructor_id ? verification.get(course.instructor_id) : undefined;
            const institutionState = course.institution_id ? institutionVerification.get(course.institution_id) : undefined;
            const plus = (instructorVerification && isSparkVerifiedPlusActive(instructorVerification)) || (institutionState && isSparkVerifiedPlusActive(institutionState));
            return <article key={course.id} className="flex flex-col rounded-2xl border border-[#e9e4da] bg-white p-5">
              <div className="flex items-start justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f5f0e5] text-[#98763b]"><BookOpen size={19} /></span><span className="rounded-full bg-[#f7f5ef] px-2.5 py-1 text-[10px] font-semibold capitalize text-[#81704d]">{course.level || "All levels"}</span></div>
              <h2 className="mt-4 text-base font-semibold">{course.title}</h2>
              {plus && <div className="mt-2"><SparkVerifiedBadge verification={(instructorVerification && isSparkVerifiedPlusActive(instructorVerification)) ? instructorVerification : institutionState!} /></div>}
              <p className="mt-2 line-clamp-3 flex-1 text-xs leading-5 text-[#77736b]">{course.description}</p>
              <div className="mt-5 flex items-center justify-between border-t border-[#f0ede7] pt-4"><strong className="text-sm">{Number(course.price_kes) === 0 ? "Free" : "KSh " + Number(course.price_kes).toLocaleString("en-KE")}</strong><span className="text-[10px] capitalize text-[#918a7e]">{course.delivery_mode || "Recorded"}</span></div>
              <Link href={"/student/course-details?courseId=" + course.id} className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#1b1b18] text-xs font-semibold text-white">{enrolled.has(course.id) ? "Open course" : "View course"} <ArrowUpRight size={14} /></Link>
            </article>;
          })}
        </div>}
  </>;
}

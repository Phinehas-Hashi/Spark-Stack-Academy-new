import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, Clock3, GraduationCap } from "lucide-react";
import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, StudentPanel } from "@/components/student/student-shell";
import { XdigitexCheckout } from "@/components/student/XdigitexCheckout";
import { CourseReviewPanel } from "@/components/student/CourseReviewPanel";
import { InstitutionMerchantCheckout } from "@/components/student/InstitutionMerchantCheckout";
import { getProfileSparkVerification, getInstitutionSparkVerification } from "@/lib/verification/read";
import { SparkVerifiedBadge } from "@/components/verification/SparkVerifiedBadge";

export default async function CourseDetailsPage({ searchParams }: { searchParams: Promise<{ courseId?: string; error?: string }> }) {
  const { courseId, error } = await searchParams;
  if (!courseId) notFound();
  const { db, profile } = await getStudentData();
  const [{ data: course }, { data: enrollment }, { data: modules }] = await Promise.all([
    db.from("courses").select("id,title,description,level,delivery_mode,price_kes,status,institution_id,instructor_id")
      .eq("id", courseId).eq("status", "published").maybeSingle(),
    db.from("enrollments").select("id,status").eq("course_id", courseId).eq("student_id", profile.id).maybeSingle(),
    db.from("course_modules").select("id,title,position").eq("course_id", courseId).order("position"),
  ]);
  if (!course) notFound();
  const [{ data: institution }, { data: instructor }] = await Promise.all([
    course.institution_id ? db.from("institutions").select("id,name,application_status").eq("id", course.institution_id).maybeSingle() : Promise.resolve({ data: null }),
    course.instructor_id ? db.from("profiles").select("id,full_name,avatar_url,role").eq("id", course.instructor_id).eq("role", "instructor").maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const [instructorVerification, institutionVerification] = await Promise.all([
    instructor ? getProfileSparkVerification(instructor.id, "instructor") : Promise.resolve(null),
    institution?.id ? getInstitutionSparkVerification(institution.id) : Promise.resolve(null),
  ]);
  const { data: lessons } = await db.from("course_lessons").select("id,module_id,title,position,is_preview,content_type")
    .eq("course_id", courseId).order("position");
  const price = Number(course.price_kes);

  return <>
    <StudentPageHeader eyebrow="Course overview" title={course.title} description={course.description} />
    {error === "payment-required" && <p className="mb-4 rounded-xl bg-amber-50 p-4 text-xs text-amber-800">This course requires payment before access is granted.</p>}
    {instructor && <section className="mb-5 rounded-xl border border-[#e9e4da] bg-white p-4 sm:p-5">
      <p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Course instructor</p>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#eee8dc] bg-[#f5f0e5] text-sm font-bold text-[#806638]">
          {instructor.avatar_url ? <span aria-hidden="true" className="h-full w-full bg-cover bg-center" style={{ backgroundImage: `url("${instructor.avatar_url}")` }} /> : (instructor.full_name || "I").split(/\s+/).map((part: string) => part[0]).slice(0, 2).join("").toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#302e28]">{instructor.full_name || "Academy Instructor"}</p>
          <p className="mt-1 text-[10px] text-[#898377]">Academy instructor</p>
          {instructorVerification && <div className="mt-2"><SparkVerifiedBadge verification={instructorVerification} size="md" showRole /></div>}
        </div>
      </div>
      {instructorVerification && instructorVerification.plusExpiresAt && <p className="mt-3 text-[10px] text-[#8a744e]">Verified Plus member · enhanced instructor identity</p>}
    </section>}
    {institution && <section className="mb-5 rounded-xl border border-[#e9e4da] bg-white p-4 sm:p-5">
      <p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Providing institution</p>
      <p className="mt-2 text-sm font-semibold text-[#302e28]">{institution.name}</p>
      {institutionVerification && <div className="mt-2"><SparkVerifiedBadge verification={institutionVerification} size="md" showRole /></div>}
    </section>}
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <StudentPanel title="Course curriculum">
        {modules?.length ? modules.map(module => <div key={module.id} className="border-b border-[#f0ede7] py-3 last:border-0">
          <h3 className="text-sm font-semibold">{module.title}</h3>
          <ul className="mt-2 space-y-2">{(lessons ?? []).filter(lesson => lesson.module_id === module.id).map(lesson => <li key={lesson.id} className="flex justify-between text-xs text-[#77736b]"><span>{lesson.title}</span><span className="text-[10px]">{lesson.is_preview ? "Preview" : lesson.content_type}</span></li>)}</ul>
        </div>) : <p className="text-xs text-[#858077]">The instructor is preparing the course curriculum.</p>}
      </StudentPanel>
      <aside className="h-fit rounded-2xl border border-[#e9e4da] bg-white p-5">
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#9b7a3e]">Course access</p>
        <p className="mt-3 text-2xl font-semibold">{price === 0 ? "Free" : "KSh " + price.toLocaleString("en-KE")}</p>
        <div className="mt-4 space-y-3 border-y border-[#f0ede7] py-4 text-xs text-[#77736b]">
          <p className="flex items-center gap-2"><GraduationCap size={15} /> {course.level || "All levels"}</p>
          <p className="flex items-center gap-2"><BookOpen size={15} /> {lessons?.length ?? 0} lessons</p>
          <p className="flex items-center gap-2"><Clock3 size={15} /> {course.delivery_mode || "Recorded"} learning</p>
        </div>
        {enrollment?.status === "active" || enrollment?.status === "completed"
          ? <Link href={"/student/course-player?courseId=" + course.id} className="mt-5 flex h-11 items-center justify-center rounded-lg bg-[#1b1b18] text-xs font-bold text-white">Start learning</Link>
          : price === 0
            ? <form action="/api/student/enrollments" method="post" className="mt-5"><input type="hidden" name="courseId" value={course.id} /><button className="h-11 w-full rounded-lg bg-[#dfc27f] text-xs font-bold text-[#211b10]">Enrol in free course</button></form>
            : course.institution_id
              ? <><p className="mt-3 text-[10px] text-[#77736b]">Institution course · {institution?.name || "Institution-owned course"}</p><InstitutionMerchantCheckout courseId={course.id} institutionName={institution?.name || "Institution"} /></>
              : <XdigitexCheckout orderType="course" courseId={course.id} amountKes={price} label="Course access" />}
        <p className="mt-3 text-[10px] leading-4 text-[#969086]">Paid course access requires verified payment confirmation.</p>
      </aside>
    </div>
    <CourseReviewPanel courseId={course.id} canReview={enrollment?.status === "active" || enrollment?.status === "completed"} />
  </>;
}

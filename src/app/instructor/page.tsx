import Link from "next/link";
import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader, InstructorPanel } from "@/components/instructor/instructor-shell";

export default async function InstructorPage() {
  const { profile, db } = await getInstructorData();
  const { data: courses } = await db.from("courses")
    .select("id,title,status,price_kes,created_at")
    .eq("instructor_id", profile.id)
    .order("created_at", { ascending: false });

  const courseIds = (courses ?? []).map(course => course.id);
  const assignmentQuery = await db.from("assignments")
    .select("id", { count: "exact", head: true })
    .eq("instructor_id", profile.id);
  const [{ count: learners }, { data: ledger }] = await Promise.all([
    courseIds.length
      ? db.from("enrollments").select("id", { count: "exact", head: true }).in("course_id", courseIds)
      : Promise.resolve({ count: 0 }),
    db.from("instructor_ledger_entries")
      .select("instructor_amount_kes")
      .eq("instructor_id", profile.id),
  ]);

  const assignmentIdsResult = await db.from("assignments")
    .select("id")
    .eq("instructor_id", profile.id);
  const assignmentIds = (assignmentIdsResult.data ?? []).map(item => item.id);
  const { count: pendingReviews } = assignmentIds.length
    ? await db.from("assignment_submissions")
        .select("id", { count: "exact", head: true })
        .in("assignment_id", assignmentIds)
        .is("score", null)
    : { count: 0 };

  const earned = (ledger ?? []).reduce(
    (sum, entry) => sum + Number(entry.instructor_amount_kes || 0), 0
  );
  const published = (courses ?? []).filter(course => course.status === "published").length;
  const drafts = (courses ?? []).filter(course => course.status === "draft").length;
  const stats = [
    { label: "Course portfolio", value: courses?.length ?? 0, note: `${published} published · ${drafts} drafts` },
    { label: "Learner enrolments", value: learners ?? 0, note: "Across your courses" },
    { label: "Awaiting review", value: pendingReviews ?? 0, note: "Submissions without a grade" },
    { label: "Recorded earnings", value: `KSh ${earned.toLocaleString("en-KE")}`, note: "Your 70% instructor share" },
  ];

  return <>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <InstructorPageHeader
        eyebrow="Teaching command centre"
        title={`Welcome back, ${profile.full_name.split(" ")[0] || "Instructor"}`}
        description="Your teaching operations, learner activity and course performance in one workspace."
      />
      <Link href="/instructor/courses" className="mb-7 inline-flex items-center justify-center rounded-lg bg-[#1b1b18] px-5 py-3 text-xs font-bold text-white shadow-lg shadow-black/10 hover:bg-[#34342e]">
        + Create a course
      </Link>
    </div>

    <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((stat, index) => (
        <article key={stat.label} className="relative overflow-hidden rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_5px_22px_rgba(30,27,20,.035)]">
          <span className="absolute right-4 top-4 text-[9px] font-extrabold tracking-[.18em] text-[#b49a68]">0{index + 1}</span>
          <p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-[#898377]">{stat.label}</p>
          <p className="mt-3 break-words text-[25px] font-bold tracking-tight text-[#20201d]">{stat.value}</p>
          <p className="mt-1 text-[10px] text-[#928c80]">{stat.note}</p>
        </article>
      ))}
    </section>

    <div className="mb-6 grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,.8fr)]">
      <InstructorPanel title="Course portfolio">
        {courses?.length ? (
          <div className="divide-y divide-[#eeeae2]">
            {courses.slice(0, 6).map(course => (
              <article key={course.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#24231f]">{course.title}</p>
                  <p className="mt-1 text-[10px] text-[#898377]">Course price · KSh {Number(course.price_kes).toLocaleString("en-KE")}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-[9px] font-bold capitalize ${course.status === "published" ? "bg-emerald-50 text-emerald-800" : "bg-[#f4f0e6] text-[#8b6a31]"}`}>{course.status}</span>
                <Link href={`/instructor/course-content?courseId=${course.id}`} className="rounded-lg border border-[#e8e3d9] px-3 py-2 text-[10px] font-bold hover:border-[#c9a45c]">Build content</Link>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#ded8ca] bg-[#faf9f6] px-5 py-8 text-center">
            <p className="text-sm font-bold">Your course portfolio is ready to start</p>
            <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-[#898377]">Create your first course, add modules and lessons, then submit it for review before it reaches the marketplace.</p>
            <Link href="/instructor/courses" className="mt-4 inline-flex rounded-lg bg-[#d7b66f] px-4 py-2.5 text-xs font-extrabold text-[#211b10]">Create your first course</Link>
          </div>
        )}
        <Link href="/instructor/courses" className="mt-5 inline-flex text-[11px] font-bold text-[#88672f]">Open course studio ↗</Link>
      </InstructorPanel>

      <InstructorPanel title="Teaching operations">
        <div className="space-y-2">
          {[
            ["Course content studio", "Build modules, lessons and previews", "/instructor/course-content"],
            ["Learner register", "Review course enrolments", "/instructor/students"],
            ["Grading desk", `${pendingReviews ?? 0} submissions awaiting review`, "/instructor/grading"],
            ["Assignments", "Set coursework and deadlines", "/instructor/assignments"],
            ["Earnings & payouts", "Review your instructor share", "/instructor/earnings"],
            ["Messages", "Respond to learner conversations", "/instructor/messages"],
          ].map(([label, note, href]) => (
            <Link key={href} href={href} className="group flex items-center justify-between gap-3 rounded-xl border border-[#eeeae2] px-4 py-3 transition hover:border-[#d7b66f] hover:bg-[#fcfbf8]">
              <span className="min-w-0">
                <b className="block text-xs">{label}</b>
                <small className="mt-1 block truncate text-[10px] text-[#898377]">{note}</small>
              </span>
              <span className="text-sm text-[#a1844d] transition group-hover:translate-x-0.5">↗</span>
            </Link>
          ))}
        </div>
      </InstructorPanel>
    </div>

    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-[#2d2c26] bg-[#171815] p-5 text-white">
        <p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#dfc27f]">Marketplace economics</p>
        <p className="mt-2 text-lg font-bold">70% instructor · 30% Academy</p>
        <p className="mt-1 text-xs leading-5 text-white/55">Your share is recorded only after a successful, reconciled course payment. Enrolment activity is not counted as earnings.</p>
        <Link href="/instructor/earnings" className="mt-4 inline-flex text-[11px] font-bold text-[#e4c984]">View earnings ledger ↗</Link>
      </div>
      <div className="rounded-2xl border border-[#e5e0d6] bg-white p-5">
        <p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9b7a3e]">Instructor support</p>
        <p className="mt-2 text-lg font-bold">Keep your teaching workspace current</p>
        <p className="mt-1 text-xs leading-5 text-[#77736b]">Maintain your professional profile, respond to learners and review notifications regularly.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/instructor/profile" className="text-[11px] font-bold text-[#88672f]">Update profile ↗</Link>
          <Link href="/instructor/notifications" className="text-[11px] font-bold text-[#88672f]">View activity ↗</Link>
        </div>
      </div>
    </div>
  </>;
}

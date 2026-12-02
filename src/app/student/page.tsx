import Link from "next/link";
import {
  ArrowUpRight,
  Award,
  Bell,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Compass,
  GraduationCap,
  LayoutDashboard,
  MessageCircle,
  Sparkles,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { requireAcademyRole } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

type EnrollmentRow = {
  id: string;
  course_id: string;
  status: string;
  enrolled_at: string | null;
};

type CourseRow = {
  id: string;
  title: string;
  description: string;
  level: string | null;
};

type LessonRow = { id: string; course_id: string };
type ProgressRow = { course_id: string; completed: boolean };
type AnnouncementRow = {
  id: string;
  title: string;
  body: string;
  published_at: string | null;
};
type NotificationRow = {
  id: string;
  title: string;
  body: string;
  action_url: string | null;
  created_at: string;
  read_at: string | null;
};

function formatDate(value: string | null) {
  if (!value) return "Recently enrolled";
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function initials(value: string) {
  return value
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "S";
}

export default async function StudentPage() {
  const { profile } = await requireAcademyRole(["student"]);
  const db = createSupabaseAdminClient();

  const now = new Date().toISOString();
  const [
    enrollmentResult,
    certificateResult,
    announcementResult,
    notificationResult,
    rewardResult,
  ] = await Promise.all([
    db
      .from("enrollments")
      .select("id,course_id,status,enrolled_at")
      .eq("student_id", profile.id)
      .order("enrolled_at", { ascending: false }),
    db
      .from("certificates")
      .select("id", { count: "exact", head: true })
      .eq("student_id", profile.id),
    db
      .from("announcements")
      .select("id,title,body,published_at")
      .or("audience.eq.all,audience.eq.students")
      .not("published_at", "is", null)
      .lte("published_at", now)
      .order("published_at", { ascending: false })
      .limit(3),
    db
      .from("notifications")
      .select("id,title,body,action_url,created_at,read_at")
      .eq("recipient_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(4),
    db
      .from("student_reward_ledger")
      .select("points")
      .eq("student_id", profile.id),
  ]);

  const enrollments = (enrollmentResult.data ?? []) as EnrollmentRow[];
  const courseIds = [...new Set(enrollments.map((item) => item.course_id))];
  const enrollmentIds = enrollments.map((item) => item.id);

  let courses: CourseRow[] = [];
  let lessons: LessonRow[] = [];
  let progress: ProgressRow[] = [];
  let courseDataError = false;

  if (courseIds.length > 0) {
    const [courseResult, lessonResult, progressResult] = await Promise.all([
      db
        .from("courses")
        .select("id,title,description,level")
        .in("id", courseIds),
      db
        .from("course_lessons")
        .select("id,course_id")
        .in("course_id", courseIds),
      db
        .from("course_progress")
        .select("course_id,completed")
        .in("enrollment_id", enrollmentIds)
        .eq("completed", true),
    ]);

    courses = (courseResult.data ?? []) as CourseRow[];
    lessons = (lessonResult.data ?? []) as LessonRow[];
    progress = (progressResult.data ?? []) as ProgressRow[];
    courseDataError = Boolean(courseResult.error || lessonResult.error || progressResult.error);
  }

  const activeEnrollments = enrollments.filter(
    (item) => item.status === "active" || item.status === "completed",
  );
  const completedLessons = progress.length;
  const overallProgress =
    lessons.length > 0
      ? Math.min(100, Math.round((completedLessons / lessons.length) * 100))
      : 0;
  const totalXp = (rewardResult.data ?? []).reduce(
    (sum, row) => sum + Number(row.points ?? 0),
    0,
  );
  const level = Math.floor(Math.max(0, totalXp) / 500) + 1;
  const levelProgress = Math.max(0, totalXp) % 500;
  const courseById = new Map(courses.map((course) => [course.id, course]));
  const lessonsByCourse = new Map<string, number>();
  const completedByCourse = new Map<string, number>();

  for (const lesson of lessons) {
    lessonsByCourse.set(
      lesson.course_id,
      (lessonsByCourse.get(lesson.course_id) ?? 0) + 1,
    );
  }
  for (const item of progress) {
    completedByCourse.set(
      item.course_id,
      (completedByCourse.get(item.course_id) ?? 0) + 1,
    );
  }

  const courseCards = activeEnrollments
    .map((enrollment) => {
      const course = courseById.get(enrollment.course_id);
      if (!course) return null;
      const total = lessonsByCourse.get(course.id) ?? 0;
      const done = completedByCourse.get(course.id) ?? 0;
      const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
      return { enrollment, course, total, done, percent };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .slice(0, 3);

  const announcements = (announcementResult.data ?? []) as AnnouncementRow[];
  const notifications = (notificationResult.data ?? []) as NotificationRow[];
  const unreadCount = notifications.filter((item) => !item.read_at).length;
  const hasDataError = [
    enrollmentResult.error,
    certificateResult.error,
    announcementResult.error,
    notificationResult.error,
    rewardResult.error,
    courseDataError,
  ].some(Boolean);

  return (
    <div className="min-h-screen bg-[#f6f5f2] text-[#191916]">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col border-r border-[#e8e3d9] bg-white px-5 py-7 lg:flex">
        <Link href="/student" className="flex items-center gap-3 px-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#171714] text-[#e2c47f]">
            <GraduationCap size={21} />
          </span>
          <span>
            <span className="block text-[13px] font-extrabold tracking-[.12em]">SPARK STACK</span>
            <span className="block text-[10px] font-semibold tracking-[.24em] text-[#9b7a3e]">ACADEMY</span>
          </span>
        </Link>

        <div className="mt-12 px-3 text-[10px] font-bold uppercase tracking-[.2em] text-[#a09a8e]">
          Learning space
        </div>
        <nav className="mt-4 space-y-1">
          <a href="#overview" className="flex items-center gap-3 rounded-xl bg-[#f4efe4] px-3 py-3 text-sm font-semibold text-[#80602c]">
            <LayoutDashboard size={17} /> Dashboard
          </a>
          <a href="#courses" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-[#68665f] transition hover:bg-[#f8f6f1]">
            <BookOpen size={17} /> My courses
          </a>
          <a href="#announcements" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-[#68665f] transition hover:bg-[#f8f6f1]">
            <Bell size={17} /> Announcements
          </a>
          <a href="#activity" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-[#68665f] transition hover:bg-[#f8f6f1]">
            <MessageCircle size={17} /> Recent activity
          </a>
          <a href="#profile" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-[#68665f] transition hover:bg-[#f8f6f1]">
            <UserRound size={17} /> My profile
          </a>
        </nav>

        <div className="mt-auto rounded-2xl bg-[#191916] p-4 text-white">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d9bd7e]/15 text-[#e3c985]">
            <Sparkles size={18} />
          </div>
          <p className="mt-4 text-sm font-semibold">Keep building your future.</p>
          <p className="mt-1 text-xs leading-5 text-white/55">One focused lesson at a time.</p>
        </div>
      </aside>

      <main className="min-h-screen lg:pl-[248px]">
        <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between border-b border-[#e8e3d9] bg-white/90 px-5 backdrop-blur md:px-9">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#9b7a3e]">Student portal</p>
            <p className="mt-1 text-sm font-semibold">Learning dashboard</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#e8e3d9] bg-white text-[#777168]" aria-label={`${unreadCount} unread notifications`}>
              <Bell size={16} />
              {unreadCount > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#c49b4e]" />}
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1b1b18] text-xs font-bold text-[#e5ca8b]">
              {initials(profile.full_name)}
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-[1440px] px-5 py-8 md:px-9 md:py-10">
          <section id="overview" className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#9b7a3e]">Your learning space</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[38px]">
                Welcome back, {profile.full_name.split(" ")[0] || "Student"}.
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#77736b]">
                Your next milestone starts with one lesson. Pick up where you left off and keep moving forward.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#77736b]">
              <CalendarDays size={15} className="text-[#a27e3e]" />
              {new Intl.DateTimeFormat("en-KE", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}
            </div>
          </section>

          <section className="relative mb-7 overflow-hidden rounded-[22px] bg-[#191916] p-6 text-white shadow-[0_18px_45px_rgba(30,25,15,.10)] md:p-8">
            <div className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full border border-[#d9bd7e]/15" />
            <div className="pointer-events-none absolute -right-2 -top-16 h-52 w-52 rounded-full border border-[#d9bd7e]/10" />
            <div className="relative max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#d9bd7e]/25 bg-[#d9bd7e]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-[#e6ce98]">
                <GraduationCap size={13} /> Student portal
              </span>
              <h2 className="mt-5 text-2xl font-semibold tracking-tight md:text-[30px]">Make progress that matters.</h2>
              <p className="mt-2 max-w-lg text-sm leading-6 text-white/60">
                Build practical skills, complete your learning path and turn every lesson into forward momentum.
              </p>
              <a href="#courses" className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-[#dfc27f] px-4 text-xs font-bold text-[#211b10] transition hover:bg-[#edd79f]">
                Continue learning <ArrowUpRight size={15} />
              </a>
            </div>
            <div className="absolute bottom-7 right-8 hidden h-28 w-28 items-center justify-center rounded-[28px] border border-[#d9bd7e]/20 bg-[#d9bd7e]/[.07] text-[#e2c47f] md:flex">
              <BookOpenCheck size={48} strokeWidth={1.15} />
            </div>
          </section>

          {hasDataError && (
            <div role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
              Some learning information could not be loaded. Your account is active; refresh this page or contact support if the issue continues.
            </div>
          )}

          <section className="mb-8 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { label: "Enrolled courses", value: activeEnrollments.length, icon: BookOpen, note: "Your learning paths" },
              { label: "Lessons completed", value: completedLessons, icon: CheckCircle2, note: "Completed milestones" },
              { label: "Overall progress", value: `${overallProgress}%`, icon: TrendingUp, note: "Across your courses" },
              { label: "Certificates", value: certificateResult.count ?? 0, icon: Award, note: "Achievements earned" },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <article key={stat.label} className="rounded-2xl border border-[#e9e4da] bg-white p-4 md:p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#77736b]">{stat.label}</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f5f0e5] text-[#98763b]"><Icon size={16} /></span>
                  </div>
                  <p className="mt-4 text-2xl font-semibold tracking-tight tabular-nums">{stat.value}</p>
                  <p className="mt-1 text-[10px] text-[#9a958b]">{stat.note}</p>
                </article>
              );
            })}
          </section>

          <section id="courses" className="mb-8">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#9b7a3e]">Pick up where you left off</p>
                <h2 className="mt-1 text-xl font-semibold">Continue learning</h2>
              </div>
              <span className="text-xs font-medium text-[#8c877e]">{activeEnrollments.length} enrolled</span>
            </div>

            {courseCards.length > 0 ? (
              <div className="grid gap-4 xl:grid-cols-2">
                {courseCards.map(({ enrollment, course, total, done, percent }) => (
                  <article key={enrollment.id} className="rounded-2xl border border-[#e9e4da] bg-white p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f4efe4] text-[#98763b]"><BookOpen size={20} /></div>
                      <span className="rounded-full bg-[#f6f3ec] px-2.5 py-1 text-[10px] font-semibold capitalize text-[#81704d]">{course.level || "Course"}</span>
                    </div>
                    <h3 className="mt-4 text-base font-semibold">{course.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#77736b]">{course.description || "Your course learning path."}</p>
                    <div className="mt-5 flex items-center justify-between text-[11px]">
                      <span className="text-[#77736b]">{done} of {total} lessons completed</span>
                      <span className="font-bold tabular-nums text-[#8b6a32]">{percent}%</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eeeae2]">
                      <div className="h-full rounded-full bg-[#c5a15d]" style={{ width: `${percent}%` }} />
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-[#f0ede7] pt-3 text-[10px] text-[#969086]">
                      <span>Joined {formatDate(enrollment.enrolled_at)}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#927039]">Course workspace <ChevronRight size={13} /></span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#dcd5c8] bg-white px-5 py-10 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f5f0e5] text-[#98763b]"><Compass size={22} /></span>
                <h3 className="mt-4 text-sm font-semibold">Your learning journey starts here</h3>
                <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-[#858077]">
                  When you enrol in a course, it will appear here with your lesson progress and next steps.
                </p>
              </div>
            )}
          </section>

          <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
            <section id="announcements" className="rounded-2xl border border-[#e9e4da] bg-white p-5 md:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#9b7a3e]">From the Academy</p>
                  <h2 className="mt-1 text-lg font-semibold">Announcements</h2>
                </div>
                <Bell size={18} className="text-[#9b7a3e]" />
              </div>
              {announcements.length > 0 ? (
                <div className="mt-4 divide-y divide-[#f0ede7]">
                  {announcements.map((item) => (
                    <article key={item.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-sm font-semibold">{item.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#77736b]">{item.body}</p>
                      <p className="mt-2 text-[10px] text-[#a19a8f]">{formatDate(item.published_at)}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="mt-5 rounded-xl bg-[#faf9f6] px-4 py-5 text-xs leading-5 text-[#858077]">There are no new Academy announcements right now.</p>
              )}
            </section>

            <section id="activity" className="rounded-2xl border border-[#e9e4da] bg-white p-5 md:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#9b7a3e]">Stay up to date</p>
                  <h2 className="mt-1 text-lg font-semibold">Recent activity</h2>
                </div>
                <Clock3 size={18} className="text-[#9b7a3e]" />
              </div>
              {notifications.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {notifications.map((item) => (
                    <article key={item.id} className="flex gap-3 rounded-xl bg-[#faf9f6] p-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#98763b]"><Bell size={14} /></span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">{item.title}</p>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-[#77736b]">{item.body}</p>
                        <p className="mt-1 text-[10px] text-[#a19a8f]">{formatDate(item.created_at)}</p>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="mt-5 rounded-xl bg-[#faf9f6] px-4 py-5 text-xs leading-5 text-[#858077]">Your latest course updates and account notifications will appear here.</p>
              )}
            </section>
          </div>

          <section id="profile" className="mt-5 flex flex-col justify-between gap-4 rounded-2xl border border-[#e9e4da] bg-white p-5 md:flex-row md:items-center md:p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1b1b18] text-sm font-bold text-[#e5ca8b]">{initials(profile.full_name)}</div>
              <div>
                <p className="text-sm font-semibold">{profile.full_name}</p>
                <p className="mt-1 text-xs text-[#858077]">{profile.email}</p>
                <span className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#68815d]"><span className="h-1.5 w-1.5 rounded-full bg-[#6d9860]" /> Active student</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <div className="rounded-xl bg-[#f8f6f1] px-4 py-3">
                <p className="text-[10px] text-[#8d877c]">Learning level</p>
                <p className="mt-1 text-sm font-semibold">Level {level}</p>
              </div>
              <div className="rounded-xl bg-[#f8f6f1] px-4 py-3">
                <p className="text-[10px] text-[#8d877c]">Experience points</p>
                <p className="mt-1 text-sm font-semibold tabular-nums">{totalXp.toLocaleString("en-KE")} XP</p>
              </div>
              <div className="rounded-xl bg-[#f8f6f1] px-4 py-3">
                <p className="text-[10px] text-[#8d877c]">Next level</p>
                <p className="mt-1 text-sm font-semibold tabular-nums">{500 - levelProgress} XP to go</p>
              </div>
            </div>
          </section>

          <footer className="flex flex-col gap-2 py-8 text-[10px] text-[#aaa398] sm:flex-row sm:items-center sm:justify-between">
            <span>© {new Date().getFullYear()} Spark Stack Academy</span>
            <span className="inline-flex items-center gap-1"><Sparkles size={11} /> Learn. Connect. Build. Work. Pay. Launch.</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

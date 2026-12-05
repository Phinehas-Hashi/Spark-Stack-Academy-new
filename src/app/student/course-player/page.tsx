import { notFound, redirect } from "next/navigation";
import { getStudentData } from "@/lib/student/data";
import SparkLearningStudio from "@/components/student/SparkLearningStudio";

type SnapshotLesson = {
  id: string; module_id: string; title: string; position: number;
  content_type: string | null; content: Record<string, unknown> | null;
};
type SnapshotModule = { id: string; title: string; position: number; lessons?: SnapshotLesson[] };

export default async function CoursePlayerPage({
  searchParams,
}: {
  searchParams: Promise<{ courseId?: string; lessonId?: string }>;
}) {
  const { courseId, lessonId } = await searchParams;
  if (!courseId) notFound();

  const { db, profile } = await getStudentData();
  const { data: enrollment } = await db
    .from("enrollments")
    .select("id,status,course_version_id")
    .eq("student_id", profile.id)
    .eq("course_id", courseId)
    .in("status", ["active", "completed"])
    .maybeSingle();

  if (!enrollment) redirect("/student/course-details?courseId=" + encodeURIComponent(courseId));
  if (!enrollment.course_version_id) notFound();

  const [{ data: release }, { data: progress }, { data: assignments }] = await Promise.all([
    db.from("course_versions")
      .select("id,version_number,title,content_snapshot")
      .eq("id", enrollment.course_version_id)
      .eq("course_id", courseId)
      .maybeSingle(),
    db.from("course_progress")
      .select("lesson_id,completed,last_position_seconds")
      .eq("enrollment_id", enrollment.id)
      .eq("course_version_id", enrollment.course_version_id),
    db.from("assignments")
      .select("id,title,instructions,due_at,max_score")
      .eq("course_id", courseId)
      .eq("course_version_id", enrollment.course_version_id)
      .eq("status", "published")
      .order("created_at", { ascending: false }),
  ]);

  if (!release) notFound();
  const snapshot = release.content_snapshot as { modules?: SnapshotModule[] } | null;
  const safeModules = Array.isArray(snapshot?.modules) ? snapshot.modules : [];
  const lessons = safeModules.flatMap((module) =>
    (Array.isArray(module.lessons) ? module.lessons : []).map((lesson) => ({
      ...lesson,
      module_id: module.id,
      content: lesson.content && typeof lesson.content === "object" ? lesson.content : {},
    })),
  );
  const completedLessonIds = (progress ?? []).filter((item) => item.completed).map((item) => item.lesson_id);
  const lessonPositions = Object.fromEntries((progress ?? []).map((item) => [item.lesson_id, item.last_position_seconds ?? 0]));

  return (
    <SparkLearningStudio
      courseId={courseId}
      courseTitle={release.title + " · v" + release.version_number}
      modules={safeModules.map(({ id, title, position }) => ({ id, title, position }))}
      lessons={lessons}
      completedLessonIds={completedLessonIds}
      initialLessonId={lessonId}
      lessonPositions={lessonPositions}
      assignments={assignments ?? []}
    />
  );
}

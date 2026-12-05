import { notFound, redirect } from "next/navigation";
import { getStudentData } from "@/lib/student/data";
import SparkLearningStudio from "@/components/student/SparkLearningStudio";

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
    .select("id,status")
    .eq("student_id", profile.id)
    .eq("course_id", courseId)
    .in("status", ["active", "completed"])
    .maybeSingle();

  if (!enrollment) redirect("/student/course-details?courseId=" + encodeURIComponent(courseId));

  const [{ data: course }, { data: modules }, { data: lessons }, { data: progress }, { data: assignments }] = await Promise.all([
    db.from("courses").select("id,title").eq("id", courseId).maybeSingle(),
    db.from("course_modules").select("id,title,position").eq("course_id", courseId).order("position"),
    db.from("course_lessons")
      .select("id,module_id,title,position,content_type,content,is_preview")
      .eq("course_id", courseId)
      .order("position"),
    db.from("course_progress").select("lesson_id,completed,last_position_seconds").eq("enrollment_id", enrollment.id),
    db.from("assignments").select("id,title,instructions,due_at,max_score").eq("course_id", courseId).eq("status", "published").order("created_at", { ascending: false }),
  ]);

  if (!course) notFound();

  const safeModules = (modules ?? []).map((module) => ({
    id: module.id,
    title: module.title,
    position: module.position,
  }));
  const safeLessons = (lessons ?? []).map((lesson) => ({
    id: lesson.id,
    module_id: lesson.module_id,
    title: lesson.title,
    position: lesson.position,
    content_type: lesson.content_type,
    content: lesson.content && typeof lesson.content === "object"
      ? lesson.content as Record<string, unknown>
      : {},
  }));
  const completedLessonIds = (progress ?? [])
    .filter((item) => item.completed)
    .map((item) => item.lesson_id);
  const lessonPositions = Object.fromEntries((progress ?? []).map((item) => [item.lesson_id, item.last_position_seconds ?? 0]));

  return (
    <SparkLearningStudio
      courseId={course.id}
      courseTitle={course.title}
      modules={safeModules}
      lessons={safeLessons}
      completedLessonIds={completedLessonIds}
      initialLessonId={lessonId}
      lessonPositions={lessonPositions}
      assignments={assignments ?? []}
    />
  );
}

import { notFound, redirect } from "next/navigation";
import { getStudentData } from "@/lib/student/data";
import SparkLearningStudio from "@/components/student/SparkLearningStudio";

export default async function CoursePlayerPage({ searchParams }: { searchParams: Promise<{ courseId?: string; lessonId?: string }> }) {
  const { courseId, lessonId } = await searchParams;
  if (!courseId) notFound();
  const { db, profile } = await getStudentData();
  const { data: enrollment } = await db.from("enrollments").select("id,status").eq("student_id", profile.id).eq("course_id", courseId).in("status", ["active", "completed"]).maybeSingle();
  if (!enrollment) redirect("/student/course-details?courseId=" + encodeURIComponent(courseId));

  const [{ data: course }, { data: modules }, { data: lessons }, { data: progress }, { data: assignments }, { data: quizzes }] = await Promise.all([
    db.from("courses").select("id,title").eq("id", courseId).maybeSingle(),
    db.from("course_modules").select("id,title,position").eq("course_id", courseId).order("position"),
    db.from("course_lessons").select("id,module_id,title,position,content_type,content,is_preview").eq("course_id", courseId).order("position"),
    db.from("course_progress").select("lesson_id,completed").eq("enrollment_id", enrollment.id),
    db.from("assignments").select("id,title,instructions,lesson_id,module_id,due_at,max_score").eq("course_id", courseId).eq("status", "published").order("created_at"),
    db.from("quizzes").select("id,title,instructions,lesson_id,module_id,pass_mark,attempts_allowed,is_paid").eq("course_id", courseId).eq("status", "published").order("created_at"),
  ]);
  if (!course) notFound();

  const moduleOrder = new Map((modules ?? []).map(m => [m.id, m.position]));
  const orderedLessons = [...(lessons ?? [])].sort((a, b) =>
    (moduleOrder.get(a.module_id) ?? 0) - (moduleOrder.get(b.module_id) ?? 0) || a.position - b.position
  );
  const completedIds = new Set((progress ?? []).filter(p => p.completed).map(p => p.lesson_id));
  const unlockedIds: string[] = [];
  let progressionOpen = true;
  for (const lesson of orderedLessons) {
    if (lesson.is_preview || completedIds.has(lesson.id) || progressionOpen) unlockedIds.push(lesson.id);
    if (!lesson.is_preview && !completedIds.has(lesson.id)) progressionOpen = false;
  }
  const firstUnlocked = unlockedIds[0] || orderedLessons[0]?.id || "";
  const safeInitialLesson = lessonId && unlockedIds.includes(lessonId) ? lessonId : firstUnlocked;

  const unlockedSet = new Set(unlockedIds);
  const isAssessmentUnlocked = (item: { lesson_id: string | null; module_id: string | null }) => {
    if (item.lesson_id) return unlockedSet.has(item.lesson_id);
    if (item.module_id) return orderedLessons.filter(l => l.module_id === item.module_id).every(l => completedIds.has(l.id));
    return true;
  };
  const visibleAssignments = (assignments ?? []).filter(item => {
    if (item.lesson_id) return completedIds.has(item.lesson_id);
    if (item.module_id) return orderedLessons.filter(l => l.module_id === item.module_id).every(l => completedIds.has(l.id));
    return true;
  });
  const visibleQuizzes = (quizzes ?? []).filter(isAssessmentUnlocked);
  const quizIds = visibleQuizzes.filter(q => !q.is_paid).map(q => q.id);
  const [{ data: submissions }, { data: attempts }, { data: questions }] = await Promise.all([
    db.from("assignment_submissions").select("assignment_id,status,score,feedback").eq("student_id", profile.id).in("assignment_id", (assignments ?? []).map(a => a.id).length ? (assignments ?? []).map(a => a.id) : ["00000000-0000-0000-0000-000000000000"]),
    quizIds.length ? db.from("quiz_attempts").select("quiz_id,attempt_number,score,passed").eq("student_id", profile.id).in("quiz_id", quizIds).order("attempt_number", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    quizIds.length ? db.from("quiz_questions").select("id,quiz_id,question_text,question_type,options,points,position").in("quiz_id", quizIds).order("position") : Promise.resolve({ data: [], error: null }),
  ]);

  const safeModules = (modules ?? []).map(m => ({ id: m.id, title: m.title, position: m.position }));
  const safeLessons = orderedLessons.map(l => ({
    id: l.id, module_id: l.module_id, title: l.title, position: l.position,
    content_type: l.content_type, content: unlockedSet.has(l.id) && l.content && typeof l.content === "object" ? l.content as Record<string, unknown> : {},
    is_preview: l.is_preview,
  }));
  const safeAssignments = visibleAssignments.map(a => ({ id: a.id, title: a.title, instructions: a.instructions, lesson_id: a.lesson_id, module_id: a.module_id, due_at: a.due_at, max_score: a.max_score }));
  const safeQuizzes = visibleQuizzes.map(q => ({
    id: q.id, title: q.title, instructions: q.instructions, lesson_id: q.lesson_id, module_id: q.module_id,
    pass_mark: q.pass_mark, attempts_allowed: q.attempts_allowed, is_paid: q.is_paid,
    questions: (questions ?? []).filter(question => question.quiz_id === q.id).map(question => ({
      id: question.id, question_text: question.question_text, question_type: question.question_type,
      options: Array.isArray(question.options) ? question.options
        .map(option => {
          if (typeof option === "string") return option;
          if (option && typeof option === "object" && "text" in option && typeof option.text === "string") return option.text;
          if (option && typeof option === "object" && "label" in option && typeof option.label === "string") return option.label;
          return "";
        })
        .filter(Boolean) : [], points: question.points,
    })),
  }));

  return <SparkLearningStudio
    courseId={course.id}
    courseTitle={course.title}
    modules={safeModules}
    lessons={safeLessons}
    completedLessonIds={[...completedIds]}
    unlockedLessonIds={unlockedIds}
    initialLessonId={safeInitialLesson}
    assignments={safeAssignments}
    assignmentSubmissions={submissions ?? []}
    quizzes={safeQuizzes}
    quizAttempts={attempts ?? []}
  />;
}
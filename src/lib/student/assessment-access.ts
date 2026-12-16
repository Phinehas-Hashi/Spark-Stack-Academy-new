import type { createSupabaseAdminClient } from "@/lib/supabase/server";

type AdminDb = ReturnType<typeof createSupabaseAdminClient>;
type AssessmentAccessCheck = (lessonId: string | null, moduleId: string | null) => boolean;

export async function createAssessmentAccessResolver(
  db: AdminDb,
  enrollmentId: string,
  courseId: string,
  requireCompletion: boolean,
): Promise<AssessmentAccessCheck> {
  const [{ data: lessons }, { data: modules }, { data: progress }] = await Promise.all([
    db.from("course_lessons").select("id,module_id,position,is_preview").eq("course_id", courseId),
    db.from("course_modules").select("id,position").eq("course_id", courseId),
    db.from("course_progress").select("lesson_id,completed").eq("enrollment_id", enrollmentId).eq("completed", true),
  ]);

  const orderedModules = [...(modules ?? [])].sort((a, b) => a.position - b.position);
  const modulePosition = new Map(orderedModules.map(item => [item.id, item.position]));
  const orderedLessons = [...(lessons ?? [])].sort((a, b) =>
    (modulePosition.get(a.module_id) ?? 0) - (modulePosition.get(b.module_id) ?? 0) ||
    a.position - b.position
  );
  const completed = new Set((progress ?? []).map(item => item.lesson_id));

  return (lessonId, moduleId) => {
    if (!lessonId && !moduleId) return true;
    if (lessonId) {
      const index = orderedLessons.findIndex(item => item.id === lessonId);
      if (index < 0) return false;
      if (orderedLessons.slice(0, index).some(item => !item.is_preview && !completed.has(item.id))) return false;
      return !requireCompletion || completed.has(lessonId);
    }
    const targetPosition = modulePosition.get(moduleId as string);
    if (targetPosition === undefined) return false;
    const moduleLessons = orderedLessons.filter(item => item.module_id === moduleId);
    if (!moduleLessons.length) return false;
    const precedingLessons = orderedLessons.filter(item =>
      (modulePosition.get(item.module_id) ?? 0) < targetPosition
    );
    if (precedingLessons.some(item => !item.is_preview && !completed.has(item.id))) return false;
    return !requireCompletion || moduleLessons.every(item => completed.has(item.id));
  };
}

export async function canAccessLearningAssessment(
  db: AdminDb,
  enrollmentId: string,
  courseId: string,
  lessonId: string | null,
  moduleId: string | null,
  requireCompletion: boolean,
): Promise<boolean> {
  if (!lessonId && !moduleId) return true;
  const canAccess = await createAssessmentAccessResolver(db, enrollmentId, courseId, requireCompletion);
  return canAccess(lessonId, moduleId);
}

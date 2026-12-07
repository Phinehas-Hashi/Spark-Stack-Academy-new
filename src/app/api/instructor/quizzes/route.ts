import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f-]{36}$/i;
export async function POST(request: Request) {
  const form = await request.formData();
  const courseId = String(form.get("courseId") || "");
  const lessonId = String(form.get("lessonId") || "") || null;
  const moduleId = String(form.get("moduleId") || "") || null;
  const title = String(form.get("title") || "").trim();
  const instructions = String(form.get("instructions") || "").trim();
  const pass = Number(form.get("passMark") || 50);
  const attempts = Number(form.get("attempts") || 2);
  const pricingKey = String(form.get("pricingKey") || "free");
  const isPaid = pricingKey !== "free";
  const back = new URL("/instructor/quizzes", request.url);
  const questions: { question_text: string; question_type: string; options: string[]; answer_key: { answer: string }; points: number; position: number }[] = [];

  for (let i = 1; i <= 8; i++) {
    const question = String(form.get("question" + i) || "").trim();
    if (!question) continue;
    const options = [1, 2, 3, 4].map(n => String(form.get("q" + i + "option" + n) || "").trim());
    const correct = Number(form.get("q" + i + "correct"));
    if (question.length < 5 || question.length > 1000 || options.some(x => !x || x.length > 300) || !Number.isInteger(correct) || correct < 1 || correct > 4) {
      back.searchParams.set("error", "question-validation");
      return NextResponse.redirect(back, 303);
    }
    questions.push({ question_text: question, question_type: "single_choice", options, answer_key: { answer: options[correct - 1] }, points: 1, position: questions.length });
  }

  if (!uuid.test(courseId) || title.length < 3 || title.length > 120 || instructions.length > 1500 ||
    !questions.length || pass < 0 || pass > 100 || !Number.isInteger(attempts) || attempts < 1 || attempts > 10 ||
    !["free", "assessment_standard", "examination_proctored"].includes(pricingKey) ||
    (lessonId && !uuid.test(lessonId)) || (moduleId && !uuid.test(moduleId))) {
    back.searchParams.set("error", "validation");
    return NextResponse.redirect(back, 303);
  }

  try {
    const { profile } = await requireAcademyUser(["instructor"]);
    const maintenance = await getMaintenanceBlock(profile, "course_publishing", "critical_write");
    if (maintenance) { back.searchParams.set("maintenance", "1"); return NextResponse.redirect(back, 303); }
    const db = createSupabaseAdminClient();
    const { data: course } = await db.from("courses").select("id").eq("id", courseId).eq("instructor_id", profile.id).maybeSingle();
    if (!course) return NextResponse.redirect(back, 303);

    if (moduleId) {
      const { data: module } = await db.from("course_modules").select("id").eq("id", moduleId).eq("course_id", courseId).maybeSingle();
      if (!module) return NextResponse.redirect(back, 303);
    }
    if (lessonId) {
      const { data: lesson } = await db.from("course_lessons").select("id,module_id").eq("id", lessonId).eq("course_id", courseId).maybeSingle();
      if (!lesson || (moduleId && lesson.module_id !== moduleId)) return NextResponse.redirect(back, 303);
    }
    if (isPaid) {
      const { data: price } = await db.from("commercial_price_catalogue").select("status,amount_kes").eq("price_key", pricingKey).maybeSingle();
      if (!price || price.status !== "approved" || !price.amount_kes) { back.searchParams.set("error", "price-not-approved"); return NextResponse.redirect(back, 303); }
    }

    const { data: quiz, error } = await db.from("quizzes").insert({
      course_id: courseId, instructor_id: profile.id, lesson_id: lessonId, module_id: moduleId,
      title, instructions, pass_mark: pass, attempts_allowed: attempts, status: "draft", is_paid: isPaid, pricing_key: isPaid ? pricingKey : null,
    }).select("id").single();
    if (error || !quiz) throw error || new Error("Quiz draft was not created.");
    const { error: questionError } = await db.from("quiz_questions").insert(questions.map(q => ({ ...q, quiz_id: quiz.id })));
    if (questionError) {
      await db.from("quizzes").delete().eq("id", quiz.id).eq("instructor_id", profile.id);
      throw questionError;
    }
    back.searchParams.set("created", "1");
    return NextResponse.redirect(back, 303);
  } catch {
    back.searchParams.set("error", "save-failed");
    return NextResponse.redirect(back, 303);
  }
}

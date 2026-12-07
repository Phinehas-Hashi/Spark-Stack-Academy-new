import {notFound,redirect} from "next/navigation";
import {getStudentData} from "@/lib/student/data";
import {StudentPageHeader,StudentPanel} from "@/components/student/student-shell";
import {canAccessLearningAssessment} from "@/lib/student/assessment-access";
export default async function TakeQuizPage({searchParams}:{searchParams:Promise<{quizId?:string}>}){
 const {quizId}=await searchParams;if(!quizId)notFound();
 const {db,profile}=await getStudentData();
 const {data:quiz}=await db.from("quizzes").select("id,course_id,title,instructions,time_limit_minutes,attempts_allowed,is_paid,lesson_id,module_id").eq("id",quizId).eq("status","published").maybeSingle();
 if(!quiz)notFound();
 const {data:enrollment}=await db.from("enrollments").select("id").eq("student_id",profile.id).eq("course_id",quiz.course_id).in("status",["active","completed"]).maybeSingle();
 if(!enrollment)notFound();
 if((quiz.lesson_id||quiz.module_id)&&!(await canAccessLearningAssessment(db,enrollment.id,quiz.course_id,quiz.lesson_id,quiz.module_id,!quiz.lesson_id && !!quiz.module_id)))notFound();
 const [{data:questions},{data:attempts}]=await Promise.all([
  db.from("quiz_questions").select("id,question_text,question_type,options,points,position").eq("quiz_id",quizId).order("position"),
  db.from("quiz_attempts").select("attempt_number,assessment_access_grant_id").eq("quiz_id",quizId).eq("student_id",profile.id).order("attempt_number",{ascending:false})
 ]);
 const attemptNo=(attempts??[]).length+1;
 if(quiz.is_paid){
  const {data:grants}=await db.from("assessment_access_grants").select("id").eq("quiz_id",quizId).eq("student_id",profile.id).order("granted_at",{ascending:false});
  let available=false;
  for(const grant of grants??[]){const {count}=await db.from("quiz_attempts").select("id",{count:"exact",head:true}).eq("assessment_access_grant_id",grant.id);if((count??0)<quiz.attempts_allowed){available=true;break;}}
  if(!available)redirect("/student/quizzes?error=payment-required");
 }else if(attemptNo>quiz.attempts_allowed)redirect("/student/quizzes");
 return <><StudentPageHeader eyebrow="Assessment" title={quiz.title} description={quiz.instructions}/><StudentPanel><p className="mb-5 text-xs text-[#77736b]">Attempt {attemptNo}{quiz.is_paid?" · Paid assessment access verified":" of "+quiz.attempts_allowed}{quiz.time_limit_minutes?" · "+quiz.time_limit_minutes+" minute time limit":""}</p><form action="/api/student/quizzes/submit" method="post" className="space-y-6"><input type="hidden" name="quizId" value={quiz.id}/>{(questions??[]).map((q,i)=>{const options=Array.isArray(q.options)?q.options as string[]:[];return <fieldset key={q.id} className="border-b border-[#f0ede7] pb-5"><legend className="text-sm font-semibold">{i+1}. {q.question_text} <span className="text-[10px] font-normal text-[#9b7a3e]">({q.points} pts)</span></legend><div className="mt-3 space-y-2">{q.question_type==="short_answer"?<input name={"answer_"+q.id} required className="w-full rounded-lg border border-[#e9e4da] p-3 text-sm" placeholder="Your answer"/>:options.map(option=><label key={option} className="flex items-center gap-2 text-xs text-[#55534d]"><input type={q.question_type==="multiple_choice"?"checkbox":"radio"} name={"answer_"+q.id} value={option} required={q.question_type!=="multiple_choice"} className="accent-[#b38d4b]"/>{option}</label>)}</div></fieldset>})}<button className="rounded-lg bg-[#dfc27f] px-5 py-3 text-xs font-bold text-[#211b10]">Submit assessment</button></form></StudentPanel></>;
}

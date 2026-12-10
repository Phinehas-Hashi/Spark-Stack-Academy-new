import {NextResponse} from "next/server";
import {getMaintenanceBlock} from "@/lib/maintenance/guard";
import {requireAcademyUser} from "@/lib/auth/require-user";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
import {canAccessLearningAssessment} from "@/lib/student/assessment-access";
export const runtime="nodejs";
function normalize(value:unknown){return String(value??"").trim().toLowerCase();}
export async function POST(request:Request){
 const form=await request.formData(),quizId=String(form.get("quizId")||""),requestedReturn=String(form.get("returnTo")||""),back=new URL(requestedReturn.startsWith("/student/course-player?")?requestedReturn:"/student/quizzes",request.url);
 if(!/^[0-9a-f-]{36}$/i.test(quizId))return NextResponse.redirect(back,303);
 try{
  const {profile}=await requireAcademyUser(["student"]);
  const blocked=await getMaintenanceBlock(profile,"course_access","critical_write");
  if(blocked){back.searchParams.set("error","maintenance");return NextResponse.redirect(back,303);}
  const db=createSupabaseAdminClient();
  const {data:quiz}=await db.from("quizzes").select("id,course_id,title,pass_mark,attempts_allowed,status,is_paid,lesson_id,module_id").eq("id",quizId).eq("status","published").maybeSingle();
  if(!quiz)return NextResponse.redirect(back,303);
  const [{data:enrollment},{data:previous},{data:questions}]=await Promise.all([
   db.from("enrollments").select("id").eq("student_id",profile.id).eq("course_id",quiz.course_id).in("status",["active","completed"]).maybeSingle(),
   db.from("quiz_attempts").select("attempt_number,assessment_access_grant_id").eq("quiz_id",quizId).eq("student_id",profile.id).order("attempt_number",{ascending:false}).limit(1),
   db.from("quiz_questions").select("id,question_type,answer_key,points").eq("quiz_id",quizId)
  ]);
  if(!enrollment||!questions?.length)return NextResponse.redirect(back,303);if((quiz.lesson_id||quiz.module_id)&&!(await canAccessLearningAssessment(db,enrollment.id,quiz.course_id,quiz.lesson_id,quiz.module_id,!quiz.lesson_id && !!quiz.module_id)))return NextResponse.redirect(back,303);
  const attemptNumber=(previous?.[0]?.attempt_number??0)+1;
  let accessGrantId:string|null=null;
  if(quiz.is_paid){
   const {data:grants}=await db.from("assessment_access_grants").select("id").eq("quiz_id",quizId).eq("student_id",profile.id).order("granted_at",{ascending:false});
   for(const grant of grants??[]){
    const {count}=await db.from("quiz_attempts").select("id",{count:"exact",head:true}).eq("assessment_access_grant_id",grant.id);
    if((count??0)<quiz.attempts_allowed){accessGrantId=grant.id;break;}
   }
   if(!accessGrantId){back.searchParams.set("error","payment-required");return NextResponse.redirect(back,303);}
  }else if(attemptNumber>quiz.attempts_allowed){return NextResponse.redirect(back,303);}
  const answers:Record<string,string|string[]>={};let earned=0,possible=0;
  for(const q of questions){
   const raw=form.getAll("answer_"+q.id).map(v=>String(v));
   answers[q.id]=q.question_type==="multiple_choice"?raw:(raw[0]??"");
   const key=q.answer_key as {answer?:string;answers?:string[]};const points=Number(q.points)||1;possible+=points;let correct=false;
   if(q.question_type==="multiple_choice"){const expected=(key.answers??[]).map(normalize).sort(),actual=raw.map(normalize).sort();correct=expected.length===actual.length&&expected.every((v,i)=>v===actual[i]);}
   else correct=normalize(raw[0])===normalize(key.answer);
   if(correct)earned+=points;
  }
  const percentage=possible?Math.round(earned/possible*10000)/100:0,passed=percentage>=Number(quiz.pass_mark);
  const {error}=await db.from("quiz_attempts").insert({quiz_id:quizId,student_id:profile.id,attempt_number:attemptNumber,answers,score:percentage,passed,submitted_at:new Date().toISOString(),graded_at:new Date().toISOString(),assessment_access_grant_id:accessGrantId});
  if(error){back.searchParams.set("error","submit-failed");return NextResponse.redirect(back,303);}
  if (passed) {
   const { data: priorQuizReward, error: rewardLookupError } = await db.from("student_reward_ledger")
    .select("id").eq("student_id", profile.id).eq("source_type", "quiz").eq("source_id", quizId).limit(1).maybeSingle();
   if (!rewardLookupError && !priorQuizReward) {
    await db.from("student_reward_ledger").upsert({
     student_id: profile.id, event_key: "quiz_pass:" + quizId, points: 25, source_type: "quiz", source_id: quizId,
    }, { onConflict: "student_id,event_key", ignoreDuplicates: true });
   }
  }
  await db.from("notifications").insert({recipient_id:profile.id,notification_type:"quiz_result",title:passed?"Quiz passed":"Quiz submitted",body:"Your score for "+quiz.title+" was "+percentage+"%.",action_url:"/student/quizzes"});
  back.searchParams.set("result",passed?"passed":"submitted");back.searchParams.set("score",String(percentage));return NextResponse.redirect(back,303);
 }catch{return NextResponse.redirect(new URL("/login",request.url),303);}
}

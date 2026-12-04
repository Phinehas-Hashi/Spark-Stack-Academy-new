import {NextResponse} from "next/server";
import {getMaintenanceBlock} from "@/lib/maintenance/guard";
import {requireAcademyUser} from "@/lib/auth/require-user";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
export async function POST(request:Request){
 const form=await request.formData();
 const courseId=String(form.get("courseId")||"");
 const title=String(form.get("title")||"").trim();
 const instructions=String(form.get("instructions")||"").trim();
 const question=String(form.get("question")||"").trim();
 const options=[1,2,3,4].map(n=>String(form.get("option"+n)||"").trim());
 const correct=Number(form.get("correct")),pass=Number(form.get("passMark")||50),attempts=Number(form.get("attempts")||2);
 const pricingKey=String(form.get("pricingKey")||"free");
 const isPaid=pricingKey!=="free";
 const back=new URL("/instructor/quizzes",request.url);
 if(!/^[0-9a-f-]{36}$/i.test(courseId)||title.length<3||title.length>120||question.length<5||options.some(x=>!x)||!Number.isInteger(correct)||correct<1||correct>4||pass<0||pass>100||!Number.isInteger(attempts)||attempts<1||attempts>10||!["free","assessment_standard","examination_proctored"].includes(pricingKey))return NextResponse.redirect(back,303);
 try{
  const {profile}=await requireAcademyUser(["instructor"]);
  const maintenance=await getMaintenanceBlock(profile,"course_publishing","critical_write");
  if(maintenance){back.searchParams.set("maintenance","1");return NextResponse.redirect(back,303);}
  const db=createSupabaseAdminClient();
  const {data:course}=await db.from("courses").select("id").eq("id",courseId).eq("instructor_id",profile.id).maybeSingle();
  if(!course)return NextResponse.redirect(back,303);
  if(isPaid){
   const {data:price}=await db.from("commercial_price_catalogue").select("status,amount_kes").eq("price_key",pricingKey).maybeSingle();
   if(!price||price.status!=="approved"||!price.amount_kes){back.searchParams.set("error","price-not-approved");return NextResponse.redirect(back,303);}
  }
  const {data:quiz,error}=await db.from("quizzes").insert({course_id:courseId,instructor_id:profile.id,title,instructions,pass_mark:pass,attempts_allowed:attempts,status:"draft",is_paid:isPaid,pricing_key:isPaid?pricingKey:null}).select("id").single();
  if(error||!quiz)throw error;
  const {error:questionError}=await db.from("quiz_questions").insert({quiz_id:quiz.id,question_text:question,question_type:"single_choice",options,answer_key:{answer:options[correct-1]},points:1,position:0});
  if(questionError)throw questionError;
  back.searchParams.set("created","1");return NextResponse.redirect(back,303);
 }catch{return NextResponse.redirect(back,303);}
}

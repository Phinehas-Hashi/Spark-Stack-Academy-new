import Link from "next/link";
import {getStudentData} from "@/lib/student/data";
import {StudentPageHeader,EmptyState} from "@/components/student/student-shell";
import {MpesaPaidServiceCheckout} from "@/components/student/MpesaPaidServiceCheckout";
import {canAccessLearningAssessment} from "@/lib/student/assessment-access";
export default async function QuizzesPage(){
 const {db,profile}=await getStudentData();
 const {data:enrollments}=await db.from("enrollments").select("id,course_id").eq("student_id",profile.id).in("status",["active","completed"]);
 const ids=(enrollments??[]).map(e=>e.course_id);
 const {data,error}=ids.length?await db.from("quizzes").select("id,title,instructions,time_limit_minutes,pass_mark,attempts_allowed,is_paid,pricing_key,course_id,lesson_id,module_id").in("course_id",ids).eq("status","published"):{data:[],error:null};
 const enrollmentByCourse=new Map((enrollments??[]).map(e=>[e.course_id,e.id]));const available=await Promise.all((data??[]).map(async item=>{const enrollmentId=enrollmentByCourse.get(item.course_id);if(!enrollmentId)return null;if((item.lesson_id||item.module_id)&&!(await canAccessLearningAssessment(db,enrollmentId,item.course_id,item.lesson_id,item.module_id,!item.lesson_id && !!item.module_id)))return null;return item;}));const visible=available.filter((item): item is Exclude<typeof item, null> => item !== null);
 const [{data:attempts},{data:grants},{data:prices},{data:stream}]=await Promise.all([
  db.from("quiz_attempts").select("quiz_id,attempt_number,score,passed,assessment_access_grant_id").eq("student_id",profile.id).order("attempt_number",{ascending:false}),
  db.from("assessment_access_grants").select("id,quiz_id").eq("student_id",profile.id).order("granted_at",{ascending:false}),
  db.from("commercial_price_catalogue").select("price_key,amount_kes,status").in("price_key",["assessment_standard","examination_proctored"]),
  db.from("commercial_revenue_streams").select("status,enabled").eq("stream_key","assessments_examinations").maybeSingle()
 ]);
 const latest=new Map<string,NonNullable<typeof attempts>[number]>();for(const a of attempts??[])if(!latest.has(a.quiz_id))latest.set(a.quiz_id,a);
 const usage=new Map<string,number>();for(const a of attempts??[])if(a.assessment_access_grant_id)usage.set(a.assessment_access_grant_id,(usage.get(a.assessment_access_grant_id)||0)+1);
 const priceMap=new Map((prices??[]).map(p=>[p.price_key,p]));
 return <><StudentPageHeader eyebrow="Knowledge checks" title="Quizzes & assessments" description="Complete free practice quizzes or access paid assessments using Founder-approved prices."/><div className="space-y-3">{error?<p className="text-xs text-amber-800">Assessments could not be loaded.</p>:!visible.length?<EmptyState title="No assessments available" description="Published quizzes for your enrolled courses appear here."/>:visible.map(q=>{
  const a=latest.get(q.id);const grant=(grants??[]).find(g=>g.quiz_id===q.id&&(usage.get(g.id)||0)<q.attempts_allowed);
  const price=q.pricing_key?priceMap.get(q.pricing_key):null;
  const canPay=!!price&&price.status==="approved"&&!!price.amount_kes;
  return <article key={q.id} className="rounded-2xl border border-[#e9e4da] bg-white p-5"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><h2 className="text-sm font-semibold">{q.title}</h2><p className="mt-1 text-xs text-[#77736b]">{q.instructions}</p><p className="mt-2 text-[10px] text-[#9b7a3e]">{q.time_limit_minutes?q.time_limit_minutes+" minutes":"No time limit"} · Pass mark {q.pass_mark}% · {q.attempts_allowed} attempt(s) · {q.is_paid?"Paid assessment":"Free practice"}</p>{a&&<p className="mt-2 text-[10px] text-[#77736b]">Latest attempt: {a.score??"Pending"}% {a.passed?"· Passed":""}</p>}</div><span className="rounded-full bg-[#f5f1e8] px-3 py-1 text-[9px] font-bold text-[#80602c]">{q.is_paid?"Paid access":"Free access"}</span></div>
  {q.is_paid?(grant?<Link href={"/student/take-quiz?quizId="+q.id} className="mt-4 inline-flex rounded-lg bg-[#1b1b18] px-4 py-3 text-xs font-semibold text-white">Start paid assessment</Link>:<div className="mt-4 max-w-sm"><p className="text-xs font-semibold text-[#292820]">{canPay?"Founder-approved fee: KSh "+Number(price.amount_kes).toLocaleString("en-KE"):"Assessment price not yet approved"}</p>{canPay&&stream?.status==="active"&&stream.enabled?<MpesaPaidServiceCheckout serviceType="assessment" itemId={q.id} amountKes={Number(price.amount_kes)} successHref={"/student/quizzes"} label="assessment"/>:<p className="mt-1 text-[10px] text-[#898377]">{canPay?"Assessment checkout has not yet been activated by the Founder.":"The Founder must approve this price before checkout is available."}</p>}</div>):<Link href={"/student/take-quiz?quizId="+q.id} className="mt-4 inline-flex rounded-lg bg-[#1b1b18] px-4 py-3 text-xs font-semibold text-white">Open quiz</Link>}
  </article>;
 })}</div></>;
}

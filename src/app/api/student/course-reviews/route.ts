import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getProfileSparkVerification } from "@/lib/verification/read";

export const runtime="nodejs";
function validId(value:string){return /^[0-9a-f-]{36}$/i.test(value);}

export async function GET(request:Request){
 try{
  const {profile}=await requireAcademyUser(["student"]);
  const courseId=new URL(request.url).searchParams.get("courseId")||"";
  if(!validId(courseId))return NextResponse.json({error:"Invalid course."},{status:400});
  const db=createSupabaseAdminClient();
  const {data:course}=await db.from("courses").select("id").eq("id",courseId).eq("status","published").maybeSingle();
  if(!course)return NextResponse.json({error:"Course not found."},{status:404});
  const [{data:reviews,error},{data:mine}]=await Promise.all([
   db.from("course_reviews").select("id,student_id,rating,review,created_at").eq("course_id",courseId).order("created_at",{ascending:false}),
   db.from("course_reviews").select("id,rating,review,created_at").eq("course_id",courseId).eq("student_id",profile.id).maybeSingle()
  ]);
  if(error)return NextResponse.json({error:"Reviews are temporarily unavailable."},{status:503});
  const ids=[...new Set((reviews??[]).map(r=>r.student_id))];
  const {data:profiles}=ids.length?await db.from("profiles").select("id,full_name").in("id",ids):{data:[]};
  const names=new Map((profiles??[]).map(p=>[p.id,p.full_name]));
  const verificationRows=await Promise.all(ids.map(async id=>({id,state:await getProfileSparkVerification(id,"student")})));
  const verificationByStudent=new Map(verificationRows.map(row=>[row.id,row.state]));
  const items=(reviews??[]).map(r=>({id:r.id,rating:r.rating,review:r.review,createdAt:r.created_at,reviewer:(names.get(r.student_id)||"Academy learner").split(" ").slice(0,1).join(""),verification:verificationByStudent.get(r.student_id)??null}));
  const average=items.length?items.reduce((sum,r)=>sum+r.rating,0)/items.length:0;
  return NextResponse.json({average,count:items.length,reviews:items,myReview:mine??null});
 }catch{return NextResponse.json({error:"Sign in to view course reviews."},{status:401});}
}

export async function POST(request:Request){
 try{
  const {profile}=await requireAcademyUser(["student"]);
  const body=await request.json() as {courseId?:string;rating?:number;review?:string};
  const courseId=String(body.courseId||"");
  const rating=Number(body.rating);
  const review=String(body.review||"").trim();
  if(!validId(courseId)||!Number.isInteger(rating)||rating<1||rating>5||review.length>1200){
   return NextResponse.json({error:"Provide a valid course, rating from 1 to 5 and a review under 1,200 characters."},{status:400});
  }
  const db=createSupabaseAdminClient();
  const [{data:enrollment},{data:course}]=await Promise.all([
   db.from("enrollments").select("id,status").eq("course_id",courseId).eq("student_id",profile.id).in("status",["active","completed"]).maybeSingle(),
   db.from("courses").select("id,status").eq("id",courseId).eq("status","published").maybeSingle()
  ]);
  if(!enrollment||!course)return NextResponse.json({error:"Only enrolled learners can review this published course."},{status:403});
  const {data,error}=await db.from("course_reviews").upsert({course_id:courseId,student_id:profile.id,rating,review},{onConflict:"course_id,student_id"}).select("id,rating,review,created_at").single();
  if(error)return NextResponse.json({error:"Your review could not be saved. Please try again."},{status:500});
  return NextResponse.json({success:true,review:data});
 }catch{return NextResponse.json({error:"Your session could not be verified."},{status:401});}
}

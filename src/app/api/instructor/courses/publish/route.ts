import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export async function POST(request:Request){
 const back=new URL("/instructor/courses",request.url);
 try{
  const form=await request.formData();const id=String(form.get("courseId")||"");
  if(!/^[0-9a-f-]{36}$/i.test(id)){back.searchParams.set("error","invalid");return NextResponse.redirect(back,303)}
  const{profile}=await requireAcademyUser(["instructor"]);const blocked=await getMaintenanceBlock(profile,"course_publishing","critical_write");if(blocked){back.searchParams.set("error","maintenance");return NextResponse.redirect(back,303)}const db=createSupabaseAdminClient();
  const{data:course}=await db.from("courses").select("id,title,status").eq("id",id).eq("instructor_id",profile.id).maybeSingle();
  if(!course||course.status!=="draft"){back.searchParams.set("error","transition");return NextResponse.redirect(back,303)}
  const[{count:modules},{count:lessons}]=await Promise.all([db.from("course_modules").select("id",{count:"exact",head:true}).eq("course_id",id),db.from("course_lessons").select("id",{count:"exact",head:true}).eq("course_id",id)]);
  if(!modules||!lessons){back.searchParams.set("error","incomplete");return NextResponse.redirect(back,303)}
  const{data:changed,error}=await db.from("courses").update({status:"submitted",published_at:null,updated_at:new Date().toISOString()}).eq("id",id).eq("instructor_id",profile.id).eq("status","draft").select("id").maybeSingle();
  if(error)throw error;if(!changed){back.searchParams.set("error","transition");return NextResponse.redirect(back,303)}
  await db.from("audit_logs").insert({actor_profile_id:profile.id,action:"course_submitted_for_review",resource_type:"course",resource_id:id,metadata:{title:course.title,moduleCount:modules,lessonCount:lessons}});
  back.searchParams.set("submitted","1");
 }catch{back.searchParams.set("error","submit-failed")}
 return NextResponse.redirect(back,303);
}
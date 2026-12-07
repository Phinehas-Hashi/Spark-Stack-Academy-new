import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft,ArrowRight,BookOpen,Clock3,GraduationCap } from "lucide-react";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getFounderPortalSetting } from "@/lib/founder/portal-settings";
import { getProfileSparkVerification } from "@/lib/verification/read";
import { SparkVerifiedBadge } from "@/components/verification/SparkVerifiedBadge";
import type { Metadata } from "next";
export const dynamic="force-dynamic";
export async function generateMetadata({params}:{params:Promise<{courseId:string}>}):Promise<Metadata>{
 const {courseId}=await params;const db=createSupabaseAdminClient();
 const marketplaceEnabled=await getFounderPortalSetting("publicMarketplaceEnabled");
 if(!marketplaceEnabled)return {title:"Marketplace unavailable",robots:{index:false,follow:false}};
 const {data}=await db.from("courses").select("id,title,description,level,delivery_mode").eq("id",courseId).eq("status","published").maybeSingle();
 if(!data)return {title:"Course not found",robots:{index:false,follow:false}};
 return {title:data.title,description:(data.description||"Explore this learning programme on Spark Stack Academy.").slice(0,155),alternates:{canonical:"/courses/"+data.id},openGraph:{type:"article",title:data.title,description:data.description||"Explore this course on Spark Stack Academy."},robots:{index:true,follow:true}};
}
export default async function PublicCoursePage({params}:{params:Promise<{courseId:string}>}){
 const {courseId}=await params;const db=createSupabaseAdminClient();
 if(!(await getFounderPortalSetting("publicMarketplaceEnabled")))notFound();
 const {data:course}=await db.from("courses").select("id,title,description,level,delivery_mode,price_kes,instructor_id,cover_image_url").eq("id",courseId).eq("status","published").maybeSingle();
 if(!course)notFound();
 const [{data:instructor},{data:modules},{data:lessons},{data:reviews}]=await Promise.all([
  db.from("profiles").select("full_name").eq("id",course.instructor_id).maybeSingle(),
  db.from("course_modules").select("id,title,position").eq("course_id",course.id).order("position"),
  db.from("course_lessons").select("id,module_id,title,position,is_preview,content_type").eq("course_id",course.id).order("position"),
  db.from("course_reviews").select("rating").eq("course_id",course.id)
 ]);
 const instructorVerification=await getProfileSparkVerification(course.instructor_id,"instructor");
 const reviewCount=reviews?.length??0;const reviewAverage=reviewCount?reviews!.reduce((sum,item)=>sum+item.rating,0)/reviewCount:0;
 return <main className="min-h-screen bg-[#f7f6f2]"><header className="border-b border-[#e7e3d9] bg-[#fbfaf7]"><div className="ssa-container flex h-[76px] items-center justify-between"><Link href="/" className="flex items-center gap-3"><img src="/brand/academy-mark.svg" alt="" className="h-10 w-10"/><span><b className="block text-[11px] tracking-[.16em]">SPARK STACK</b><small className="mt-1 block text-[8px] tracking-[.25em] text-[#9b7940]">ACADEMY</small></span></Link><Link href="/login" className="text-xs font-bold text-[#80602c]">Sign in →</Link></div></header><div className="ssa-container py-12"><Link href="/courses" className="inline-flex items-center gap-2 text-[10px] font-bold text-[#8b6a36]"><ArrowLeft size={13}/> Course catalogue</Link><div className="mt-10 grid gap-8 lg:grid-cols-[1fr_330px]"><div>{course.cover_image_url&&<div className="mb-8 aspect-video overflow-hidden rounded-xl border border-[#e5e0d5] bg-[#211f1a]"><img src={course.cover_image_url} alt={course.title+" course cover"} className="h-full w-full object-cover"/></div>}<p className="ssa-eyebrow">Published course</p><h1 className="mt-3 text-4xl font-semibold tracking-[-.04em]">{course.title}</h1><p className="mt-5 max-w-3xl text-sm leading-7 text-[#77766d]">{course.description}</p><div className="mt-7 flex flex-wrap gap-5 text-xs text-[#77766d]"><span className="inline-flex items-center gap-2"><GraduationCap size={15}/>{course.level||"Open level"}</span><span className="inline-flex items-center gap-2"><BookOpen size={15}/>{lessons?.length??0} lessons</span><span className="inline-flex items-center gap-2"><Clock3 size={15}/>{course.delivery_mode||"Recorded"} delivery</span><span className="text-[#8b6a36]">{reviewCount?reviewAverage.toFixed(1)+" / 5 · "+reviewCount+" reviews":"Not yet rated"}</span></div><section className="mt-12"><h2 className="text-xl font-semibold">Course curriculum</h2><div className="mt-5 space-y-3">{modules?.length?modules.map(module=><article key={module.id} className="border border-[#e5e0d5] bg-[#fbfaf7] p-5"><h3 className="text-sm font-semibold">{module.title}</h3><ul className="mt-3 space-y-2">{(lessons??[]).filter(lesson=>lesson.module_id===module.id).map(lesson=><li key={lesson.id} className="flex items-center justify-between gap-3 text-xs text-[#77766d]"><span>{lesson.title}</span><span className="text-[9px]">{lesson.is_preview?"Preview":lesson.content_type}</span></li>)}</ul></article>):<p className="text-xs text-[#77766d]">The instructor is preparing the curriculum.</p>}</div></section></div><aside className="h-fit border border-[#e5e0d5] bg-[#fbfaf7] p-6"><p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9b7a3e]">Course enrolment</p><p className="mt-3 text-3xl font-semibold">{Number(course.price_kes)===0?"Free":"KSh "+Number(course.price_kes).toLocaleString("en-KE")}</p><div className="mt-5 border-y border-[#e9e4da] py-4"><p className="text-[9px] uppercase tracking-wider text-[#9a9488]">Course instructor</p><div className="mt-2 flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">{instructor?.full_name||"Academy instructor"}</p>{instructorVerification&&<SparkVerifiedBadge verification={instructorVerification} size="sm"/>}</div></div><p className="mt-4 text-[10px] leading-5 text-[#77766d]">Sign in or create a learner account to enrol and access the course through your student workspace.</p><Link href="/signup" className="mt-5 flex h-11 items-center justify-center gap-2 bg-[#1b1d18] text-[10px] font-bold text-[#f1dfb8]">Create learner account <ArrowRight size={13}/></Link><Link href="/login" className="mt-3 block text-center text-[10px] font-bold text-[#8b6a36]">Already registered? Sign in</Link></aside></div></div></main>;
}

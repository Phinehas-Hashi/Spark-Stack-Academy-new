import type { MetadataRoute } from "next";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
const base=(process.env.NEXT_PUBLIC_SITE_URL||"https://spark-stack-academy-new-emv9.vercel.app").replace(/\/$/,"");
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const fixed=["","/courses","/faq","/help-center","/privacy","/terms","/legal/cookies","/legal/ip","/legal/instructor","/legal/institution","/legal/refunds","/legal/acceptable-use","/verify-certificate"];
 let courseUrls:MetadataRoute.Sitemap=[];
 try{
  const db=createSupabaseAdminClient();
  const {data}=await db.from("courses").select("id,updated_at,published_at").eq("status","published").limit(5000);
  courseUrls=(data??[]).map(course=>({url:base+"/courses/"+course.id,lastModified:new Date(course.updated_at||course.published_at||Date.now()),changeFrequency:"weekly",priority:0.7}));
 }catch(error){console.error("Sitemap course discovery failed:",error);}
 const pages=fixed.map(route=>({url:base+route,lastModified:new Date(),changeFrequency:route===""?"weekly" as const:"monthly" as const,priority:route===""?1:0.6}));
 return [...pages,...courseUrls];
}

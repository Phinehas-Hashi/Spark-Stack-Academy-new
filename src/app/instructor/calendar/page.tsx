import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader, InstructorPanel } from "@/components/instructor/instructor-shell";
export default async function InstructorCalendarPage(){
 const {db,profile}=await getInstructorData();
 const {data:courses,error:coursesError}=await db.from("courses").select("id,title").eq("instructor_id",profile.id);
 const ids=(courses??[]).map(c=>c.id);
 const {data:assignments,error}=ids.length?await db.from("assignments").select("id,title,due_at,course_id").in("course_id",ids).eq("status","published").not("due_at","is",null).order("due_at"):{data:[],error:null};
 const titles=new Map((courses??[]).map(c=>[c.id,c.title]));
 return <><InstructorPageHeader eyebrow="Teaching schedule" title="Teaching calendar" description="Review published assignment deadlines across the courses you teach."/>
 <InstructorPanel title="Upcoming course deadlines">{coursesError||error?<p className="text-xs text-amber-800">Calendar data could not be loaded. Refresh or contact support if the issue continues.</p>:!assignments?.length?<div className="py-8 text-center"><p className="text-sm font-semibold text-[#33332d]">No published deadlines yet</p><p className="mt-2 text-xs text-[#77736b]">Assignment due dates from your published courses will appear here.</p></div>:<div className="divide-y divide-[#eee9df]">{assignments.map(item=><article key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"><div><p className="text-sm font-semibold text-[#272720]">{item.title}</p><p className="mt-1 text-[10px] text-[#927039]">{titles.get(item.course_id)??"Your course"}</p></div><time dateTime={item.due_at} className="text-xs font-semibold text-[#5e5a50]">{new Date(item.due_at!).toLocaleString("en-KE",{dateStyle:"medium",timeStyle:"short"})}</time></article>)}</div>}</InstructorPanel>
 <p className="mt-4 text-[10px] leading-5 text-[#8b877d]">This initial calendar displays published assignment deadlines. Live teaching sessions, personal events and external calendar synchronisation are not yet connected.</p></>;
}

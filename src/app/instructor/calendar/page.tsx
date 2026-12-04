import { getInstructorData } from "@/lib/instructor/data";
import { InstructorPageHeader } from "@/components/instructor/instructor-shell";
import { AcademicCalendar } from "@/components/calendar/AcademicCalendar";
export default async function InstructorCalendarPage(){
 const {db,profile}=await getInstructorData();
 const {data:courses,error:coursesError}=await db.from("courses").select("id,title").eq("instructor_id",profile.id);
 const ids=(courses??[]).map(c=>c.id);
 const {data:assignments,error}=ids.length?await db.from("assignments").select("id,title,due_at,course_id").in("course_id",ids).eq("status","published").not("due_at","is",null).order("due_at"):{data:[],error:null};
 const titles=new Map((courses??[]).map(c=>[c.id,c.title]));
 const events=(assignments??[]).map(item=>({id:item.id,title:item.title,dueAt:item.due_at!,context:titles.get(item.course_id)??"Your course",kind:"Learner assignment deadline"}));
 return <><InstructorPageHeader eyebrow="Teaching schedule" title="Teaching calendar" description="Review published assignment deadlines across the courses you teach."/>{coursesError||error?<p className="rounded-xl bg-amber-50 p-4 text-xs text-amber-800">Calendar data could not be loaded. Refresh or contact support if the issue continues.</p>:<AcademicCalendar events={events} emptyMessage="Assignment deadlines from your published courses will appear here."/>}<p className="mt-4 text-[10px] leading-5 text-[#8b877d]">This calendar currently displays published assignment deadlines. Live teaching sessions, personal events and external calendar synchronisation are not yet connected.</p></>;
}
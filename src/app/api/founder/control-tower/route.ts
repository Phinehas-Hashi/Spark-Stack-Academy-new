import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const roles = ["founder","admin","institution_owner","institution_staff","instructor","student"];
const portals = ["student","instructor","admin","institution","founder"];
const services = ["authentication","course_access","marketplace","course_publishing","enrollment","payments","mpesa","instructor_payouts","institution_onboarding"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function writeAudit(db: ReturnType<typeof createSupabaseAdminClient>, actor: string, action: string, id: string, metadata: Record<string, unknown> = {}) {
 const {error}=await db.from("audit_logs").insert({actor_profile_id:actor,action,resource_type:"maintenance_windows",resource_id:id,metadata});
 if(error)console.error("Control Tower audit write failed:",error.message);
}

export async function GET(){
 try{await requireAcademyUser(["founder"]);}catch{return NextResponse.json({error:"Founder authorization is required."},{status:403});}
 const db=createSupabaseAdminClient();
 const [{data:events,error},{data:jobs,error:jobsError},{data:audits}]=await Promise.all([
  db.from("maintenance_windows").select("*").order("created_at",{ascending:false}).limit(100),
  db.from("maintenance_notification_jobs").select("id,maintenance_id,event_key,scheduled_for,status").order("scheduled_for",{ascending:false}).limit(500),
  db.from("audit_logs").select("resource_id,metadata").eq("resource_type","maintenance_windows").eq("action","founder_maintenance_scheduled").order("created_at",{ascending:false}).limit(100)
 ]);
 if(error||jobsError){console.error("Control Tower read failed:",error?.message||jobsError?.message);return NextResponse.json({error:"Control Tower records are temporarily unavailable."},{status:500});}
 const grouped=new Map<string,NonNullable<typeof jobs>>();
 const severityById=new Map<string,string>();
 for(const audit of audits??[]){const metadata=audit.metadata as {severity?:string}|null;if(!severityById.has(audit.resource_id)&&metadata?.severity)severityById.set(audit.resource_id,metadata.severity);}
 for(const job of jobs??[]){const list=grouped.get(job.maintenance_id)??[];list.push(job);grouped.set(job.maintenance_id,list);}
 return NextResponse.json({events:(events??[]).map(event=>({...event,severity:severityById.get(event.id)??"medium",jobs:grouped.get(event.id)??[]}))});
}

export async function POST(request:Request){
 let actor:string;
 try{const auth=await requireAcademyUser(["founder"]);actor=auth.profile.id;}catch{return NextResponse.json({error:"Founder authorization is required."},{status:403});}
 let body:Record<string,unknown>;
 try{body=await request.json() as Record<string,unknown>;}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 const title=String(body.title??"").trim(),description=String(body.description??"").trim();
 const scope=String(body.scope??""),mode=String(body.mode??"maintenance"),severity=String(body.severity??"medium");
 const targetPortals=Array.isArray(body.targetPortals)?body.targetPortals.filter((v):v is string=>typeof v==="string"):[];
 const targetServices=Array.isArray(body.targetServices)?body.targetServices.filter((v):v is string=>typeof v==="string"):[];
 const notifyRoles=Array.isArray(body.notifyRoles)?body.notifyRoles.filter((v):v is string=>typeof v==="string"):[];
 const startsAt=new Date(String(body.startsAt??"")),endsAt=new Date(String(body.endsAt??"")),now=new Date();
 if(title.length<5||title.length>120)return NextResponse.json({error:"Enter a title between 5 and 120 characters."},{status:400});
 if(description.length>2000)return NextResponse.json({error:"Description cannot exceed 2,000 characters."},{status:400});
 if(!["platform","portals","services"].includes(scope))return NextResponse.json({error:"Choose a valid maintenance scope."},{status:400});
 if(!["maintenance","read_only","limited"].includes(mode))return NextResponse.json({error:"Choose a valid operating mode."},{status:400});
 if(!["low","medium","high","critical"].includes(severity))return NextResponse.json({error:"Choose a valid maintenance severity."},{status:400});
 if(severity==="critical"&&body.criticalApprovalConfirmed!==true)return NextResponse.json({error:"Explicit Founder approval is required for critical maintenance."},{status:403});
 if(!Number.isFinite(startsAt.getTime())||!Number.isFinite(endsAt.getTime())||endsAt<=startsAt)return NextResponse.json({error:"Enter valid start and end times. End must be after start."},{status:400});
 if(startsAt.getTime()<now.getTime()-60000)return NextResponse.json({error:"Start time cannot be in the past. Use the current time for emergency maintenance."},{status:400});
 if(endsAt<=now)return NextResponse.json({error:"Maintenance end time must be in the future."},{status:400});
 if(scope==="portals"&&(!targetPortals.length||targetPortals.some(v=>!portals.includes(v))))return NextResponse.json({error:"Select at least one valid portal."},{status:400});
 if(scope==="services"&&(!targetServices.length||targetServices.some(v=>!services.includes(v))))return NextResponse.json({error:"Select at least one valid service."},{status:400});
 if(!notifyRoles.length||notifyRoles.some(v=>!roles.includes(v)))return NextResponse.json({error:"Select at least one valid notification audience."},{status:400});
 const allPortals=scope==="platform"?portals:scope==="portals"?targetPortals:[];
 const allServices=scope==="services"?targetServices:[];
 const db=createSupabaseAdminClient(),initialStatus=startsAt<=now?"active":"scheduled";
 const {data:event,error}=await db.from("maintenance_windows").insert({
  title,description,scope,target_portals:allPortals,target_services:allServices,mode,status:initialStatus,
  starts_at:startsAt.toISOString(),ends_at:endsAt.toISOString(),notify_roles:notifyRoles,created_by:actor,
  activated_at:initialStatus==="active"?now.toISOString():null
 }).select("*").single();
 if(error||!event){console.error("Control Tower schedule creation failed:",error?.message);return NextResponse.json({error:"Could not create the maintenance window."},{status:500});}
 const jobs=[{event_key:"scheduled",scheduled_for:now.toISOString()},{event_key:"started",scheduled_for:startsAt.toISOString()},{event_key:"completed",scheduled_for:endsAt.toISOString()}];
 const untilStart=startsAt.getTime()-now.getTime();
 if(untilStart>=86400000)jobs.push({event_key:"reminder_24h",scheduled_for:new Date(startsAt.getTime()-86400000).toISOString()});
 if(untilStart>=3600000)jobs.push({event_key:"reminder_1h",scheduled_for:new Date(startsAt.getTime()-3600000).toISOString()});
 const {error:queueError}=await db.from("maintenance_notification_jobs").insert(jobs.map(job=>({...job,maintenance_id:event.id,audience_roles:notifyRoles})));
 if(queueError){await db.from("maintenance_windows").delete().eq("id",event.id);console.error("Control Tower queue failed:",queueError.message);return NextResponse.json({error:"Notification jobs could not be queued. No schedule was retained."},{status:500});}
 await writeAudit(db,actor,"founder_maintenance_scheduled",event.id,{scope,mode,severity,critical_approval_confirmed:severity==="critical",approved_by:severity==="critical"?actor:null,approved_at:severity==="critical"?new Date().toISOString():null,target_portals:allPortals,target_services:allServices,notify_roles:notifyRoles,starts_at:startsAt.toISOString(),ends_at:endsAt.toISOString()});
 return NextResponse.json({event:{...event,jobs:jobs.map((job,index)=>({...job,id:"pending-"+index,status:"pending"}))}},{status:201});
}

export async function PATCH(request:Request){
 let actor:string;
 try{const auth=await requireAcademyUser(["founder"]);actor=auth.profile.id;}catch{return NextResponse.json({error:"Founder authorization is required."},{status:403});}
 let body:{id?:string;action?:string};
 try{body=await request.json() as {id?:string;action?:string};}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 const id=String(body.id??""),action=String(body.action??"");
 if(!uuid.test(id)||!["cancel","complete"].includes(action))return NextResponse.json({error:"Choose a valid maintenance event and action."},{status:400});
 const db=createSupabaseAdminClient();
 const {data:existing,error:readError}=await db.from("maintenance_windows").select("*").eq("id",id).maybeSingle();
 if(readError)return NextResponse.json({error:"Could not load maintenance event."},{status:500});
 if(!existing)return NextResponse.json({error:"Maintenance event not found."},{status:404});
 if(action==="cancel"&&existing.status!=="scheduled")return NextResponse.json({error:"Only scheduled maintenance can be cancelled."},{status:409});
 if(action==="complete"&&existing.status!=="active")return NextResponse.json({error:"Only active maintenance can be marked complete."},{status:409});
 const now=new Date().toISOString(),nextStatus=action==="cancel"?"cancelled":"completed";
 const {data:updated,error:updateError}=await db.from("maintenance_windows").update({status:nextStatus,updated_at:now,completed_at:action==="complete"?now:null}).eq("id",id).select("*").single();
 if(updateError||!updated)return NextResponse.json({error:"Could not update maintenance event."},{status:500});
 if(action==="cancel"||action==="complete")await db.from("maintenance_notification_jobs").update({status:"cancelled"}).eq("maintenance_id",id).eq("status","pending");
 const eventKey=action==="cancel"?"cancelled":"completed_early";
 const {error:queueError}=await db.from("maintenance_notification_jobs").insert({maintenance_id:id,event_key:eventKey,scheduled_for:now,audience_roles:existing.notify_roles});
 if(queueError){console.error("Control Tower update queue failed:",queueError.message);return NextResponse.json({error:"Event changed, but its notification could not be queued. Contact support before retrying."},{status:500});}
 await writeAudit(db,actor,action==="cancel"?"founder_maintenance_cancelled":"founder_maintenance_completed_early",id,{previous_status:existing.status});
 return NextResponse.json({event:updated});
}

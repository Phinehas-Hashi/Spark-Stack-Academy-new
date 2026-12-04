import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const severities=["low","medium","high","critical"];
const statuses=["investigating","identified","monitoring","resolved"];
const portals=["student","instructor","admin","institution","founder"];
const services=["authentication","course_access","marketplace","course_publishing","enrollment","payments","mpesa","instructor_payouts","institution_onboarding"];
type Log={id:string;action:string;resource_id:string;actor_profile_id:string;metadata:Record<string,unknown>;created_at:string};
function rolesForPortals(values:unknown[]){
 const map:Record<string,string[]>={student:["student"],instructor:["instructor"],admin:["admin"],institution:["institution_owner","institution_staff"],founder:["founder"]};
 return [...new Set(values.flatMap(value=>map[String(value)]||[]))];
}
async function notifyAffected(db:ReturnType<typeof createSupabaseAdminClient>,roles:string[],title:string,body:string,metadata:Record<string,unknown>){
 if(!roles.length)return 0;
 const {data:people,error}=await db.from("profiles").select("id").eq("account_status","active").in("role",roles).limit(10000);
 if(error){console.error("Incident notification recipient lookup failed:",error.message);return 0;}
 if(!people?.length)return 0;
 const {error:notifyError}=await db.from("notifications").insert(people.map(person=>({recipient_id:person.id,notification_type:"service_incident",title,body,metadata})));
 if(notifyError){console.error("Incident notification dispatch failed:",notifyError.message);return 0;}
 return people.length;
}


function aggregate(rows:Log[]){
 const grouped=new Map<string,Log[]>();
 for(const row of rows){const list=grouped.get(row.resource_id)||[];list.push(row);grouped.set(row.resource_id,list);}
 return [...grouped.entries()].map(([id,items])=>{
  const ordered=[...items].sort((a,b)=>new Date(a.created_at).getTime()-new Date(b.created_at).getTime());
  const first=ordered.find(x=>x.action==="academy_incident_created");const latest=ordered[ordered.length-1];
  if(!first)return null;
  const base=first.metadata as Record<string,unknown>;
  return {id,title:String(base.title||"Untitled incident"),summary:String(base.summary||""),impact:String(base.impact||""),severity:String(latest.metadata.severity||base.severity||"medium"),status:String(latest.metadata.status||base.status||"investigating"),affected_portals:Array.isArray(base.affected_portals)?base.affected_portals:[],affected_services:Array.isArray(base.affected_services)?base.affected_services:[],maintenance_id:typeof base.maintenance_id==="string"?base.maintenance_id:null,created_at:first.created_at,updated_at:latest.created_at,timeline:ordered.map(x=>({action:x.action,created_at:x.created_at,actor_profile_id:x.actor_profile_id,metadata:x.metadata}))};
 }).filter(Boolean).sort((a,b)=>new Date(b!.updated_at).getTime()-new Date(a!.updated_at).getTime());
}

export async function GET(){
 try{await requireAcademyUser(["founder"]);}catch{return NextResponse.json({error:"Founder authorization is required."},{status:403});}
 const db=createSupabaseAdminClient();
 const {data,error}=await db.from("audit_logs").select("id,action,resource_id,actor_profile_id,metadata,created_at").eq("resource_type","academy_incidents").order("created_at",{ascending:false}).limit(1000);
 if(error){console.error("Incident register read failed:",error.message);return NextResponse.json({error:"Incident records are temporarily unavailable."},{status:500});}
 return NextResponse.json({incidents:aggregate((data||[]) as Log[])});
}

export async function POST(request:Request){
 let actor:string;
 try{const auth=await requireAcademyUser(["founder"]);actor=auth.profile.id;}catch{return NextResponse.json({error:"Founder authorization is required."},{status:403});}
 let body:Record<string,unknown>;
 try{body=await request.json() as Record<string,unknown>;}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 const title=String(body.title||"").trim(),summary=String(body.summary||"").trim(),impact=String(body.impact||"").trim();
 const severity=String(body.severity||"medium");
 const affectedPortals=Array.isArray(body.affectedPortals)?body.affectedPortals.filter((x):x is string=>typeof x==="string"):[];
 const affectedServices=Array.isArray(body.affectedServices)?body.affectedServices.filter((x):x is string=>typeof x==="string"):[];
 const maintenanceId=body.maintenanceId==null?null:String(body.maintenanceId);
 if(title.length<5||title.length>140||summary.length<10||summary.length>2000||impact.length>1200)return NextResponse.json({error:"Provide a title, summary and impact within the stated limits."},{status:400});
 if(!severities.includes(severity))return NextResponse.json({error:"Choose a valid incident severity."},{status:400});
 if(affectedPortals.some(x=>!portals.includes(x))||affectedServices.some(x=>!services.includes(x)))return NextResponse.json({error:"One or more affected areas are invalid."},{status:400});
 if(maintenanceId&&!uuid.test(maintenanceId))return NextResponse.json({error:"Choose a valid maintenance window."},{status:400});
 const db=createSupabaseAdminClient(),id=crypto.randomUUID(),now=new Date().toISOString();
 if(maintenanceId){const {data:window,error}=await db.from("maintenance_windows").select("id").eq("id",maintenanceId).maybeSingle();if(error||!window)return NextResponse.json({error:"The linked maintenance window was not found."},{status:404});}
 const metadata={title,summary,impact,severity,status:"investigating",affected_portals:affectedPortals,affected_services:affectedServices,maintenance_id:maintenanceId};
 const {error}=await db.from("audit_logs").insert({actor_profile_id:actor,action:"academy_incident_created",resource_type:"academy_incidents",resource_id:id,metadata});
 if(error){console.error("Incident creation failed:",error.message);return NextResponse.json({error:"Could not record the incident."},{status:500});}
 if(severity==="high"||severity==="critical")await notifyAffected(db,rolesForPortals(affectedPortals),"Academy service incident",title+": "+summary,{incident_id:id,severity,affected_portals:affectedPortals,affected_services:affectedServices});
 const incident={id,title,summary,impact,severity,status:"investigating",affected_portals:affectedPortals,affected_services:affectedServices,maintenance_id:maintenanceId,created_at:now,updated_at:now,timeline:[{action:"academy_incident_created",created_at:now,metadata}]};
 return NextResponse.json({incident},{status:201});
}

export async function PATCH(request:Request){
 let actor:string;
 try{const auth=await requireAcademyUser(["founder"]);actor=auth.profile.id;}catch{return NextResponse.json({error:"Founder authorization is required."},{status:403});}
 let body:{id?:string;update?:string;status?:string};
 try{body=await request.json() as typeof body;}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 const id=String(body.id||""),update=String(body.update||"").trim(),status=body.status==null?undefined:String(body.status);
 if(!uuid.test(id)||update.length<3||update.length>2000)return NextResponse.json({error:"Provide a valid incident and an update between 3 and 2,000 characters."},{status:400});
 if(status&&!statuses.includes(status))return NextResponse.json({error:"Choose a valid incident status."},{status:400});
 const db=createSupabaseAdminClient();
 const {data:rows,error:readError}=await db.from("audit_logs").select("id,action,resource_id,actor_profile_id,metadata,created_at").eq("resource_type","academy_incidents").eq("resource_id",id).order("created_at",{ascending:true});
 if(readError)return NextResponse.json({error:"Could not load the incident history."},{status:500});
 const current=aggregate((rows||[]) as Log[])[0];
 if(!current)return NextResponse.json({error:"Incident not found."},{status:404});
 if(current.status==="resolved")return NextResponse.json({error:"Resolved incidents are read-only. Create a new incident if the issue returns."},{status:409});
 const metadata={update,status:status||current.status,severity:current.severity};
 const {error}=await db.from("audit_logs").insert({actor_profile_id:actor,action:"academy_incident_updated",resource_type:"academy_incidents",resource_id:id,metadata});
 if(error){console.error("Incident update failed:",error.message);return NextResponse.json({error:"Could not publish the incident update."},{status:500});}
 if(current.severity==="high"||current.severity==="critical"||status==="resolved")await notifyAffected(db,rolesForPortals(current.affected_portals as unknown[]),"Academy incident update",update,{incident_id:id,severity:current.severity,status:status||current.status});
 const now=new Date().toISOString();
 const incident={...current,status:status||current.status,updated_at:now,timeline:[...current.timeline,{action:"academy_incident_updated",created_at:now,metadata}]};
 return NextResponse.json({incident});
}

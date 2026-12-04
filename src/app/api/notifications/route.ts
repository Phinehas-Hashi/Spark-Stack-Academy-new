import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const portalForRole:Record<string,string>={student:"student",instructor:"instructor",admin:"admin",founder:"founder",institution_owner:"institution",institution_staff:"institution"};
const servicePortals:Record<string,string[]>={authentication:["student","instructor","admin","founder","institution"],course_access:["student","instructor","institution","admin"],marketplace:["student","instructor"],course_publishing:["instructor","admin"],enrollment:["student","institution","admin"],payments:["student","institution","admin"],mpesa:["student","institution","admin"],instructor_payouts:["instructor","admin"],institution_onboarding:["institution","admin"]};
function affectsPortal(event:{scope:string;target_portals:string[];target_services:string[]},portal:string){if(event.scope==="platform")return true;if(event.scope==="portals")return event.target_portals.includes(portal);return event.target_services.some(service=>(servicePortals[service]??[]).includes(portal));}
export async function GET(){let profile;try{({profile}=await requireAcademyUser(["student","instructor","admin","founder","institution_owner","institution_staff"]));}catch{return NextResponse.json({error:"Authentication required."},{status:401});}
const db=createSupabaseAdminClient(),now=new Date(),horizon=new Date(now.getTime()+7*86400000);
const [{data:notifications,error:noticeError},{data:maintenance,error:maintenanceError},{count:unreadCount,error:unreadError}]=await Promise.all([
db.from("notifications").select("id,title,body,created_at,read_at,notification_type,action_url,metadata").eq("recipient_id",profile.id).order("created_at",{ascending:false}).limit(50),
db.from("maintenance_windows").select("id,title,description,scope,target_portals,target_services,mode,status,starts_at,ends_at").in("status",["scheduled","active"]).lte("starts_at",horizon.toISOString()).gt("ends_at",now.toISOString()).order("starts_at",{ascending:true}).limit(100),
db.from("notifications").select("id",{count:"exact",head:true}).eq("recipient_id",profile.id).is("read_at",null)
]);
if(noticeError||maintenanceError||unreadError){console.error("Academy notifications read failed:",noticeError?.message||maintenanceError?.message);return NextResponse.json({error:"Notifications are temporarily unavailable."},{status:500});}
const portal=portalForRole[profile.role];const relevant=(maintenance??[]).filter(event=>affectsPortal(event,portal));
return NextResponse.json({notifications:notifications??[],unreadCount:unreadCount??0,maintenance:relevant},{headers:{"Cache-Control":"private, no-store, max-age=0"}});}
export async function PATCH(request:Request){let profile;try{({profile}=await requireAcademyUser(["student","instructor","admin","founder","institution_owner","institution_staff"]));}catch{return NextResponse.json({error:"Authentication required."},{status:401});}
let body:{id?:string;all?:boolean};try{body=await request.json() as {id?:string;all?:boolean};}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
const db=createSupabaseAdminClient(),now=new Date().toISOString();const query=db.from("notifications").update({read_at:now}).eq("recipient_id",profile.id).is("read_at",null);
if(body.all===true){const{error}=await query;if(error)return NextResponse.json({error:"Could not mark notifications as read."},{status:500});return NextResponse.json({success:true});}
if(!body.id||!/^[0-9a-f-]{36}$/i.test(body.id))return NextResponse.json({error:"A valid notification ID is required."},{status:400});
const{error}=await query.eq("id",body.id);if(error)return NextResponse.json({error:"Could not mark notification as read."},{status:500});return NextResponse.json({success:true});}

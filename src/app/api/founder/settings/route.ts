import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { FOUNDER_CONFIG_DEFAULTS, FOUNDER_CONFIG_SECTIONS, type FounderConfigSection } from "@/lib/founder/configuration";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sectionKeys=new Set<string>(FOUNDER_CONFIG_SECTIONS.map(section=>section.key));
const sensitiveKeys=new Set<string>(FOUNDER_CONFIG_SECTIONS.filter(section=>section.sensitive).map(section=>section.key));
function fail(error:unknown){const message=error instanceof Error?error.message:"";const status=message==="UNAUTHENTICATED"?401:message==="FORBIDDEN"?403:500;return NextResponse.json({error:status===401?"Sign in with the Founder account.":status===403?"Founder authorization is required.":"Founder settings service is temporarily unavailable."},{status});}
async function founder(){return requireAcademyUser(["founder"]);}
async function audit(db:ReturnType<typeof createSupabaseAdminClient>,actor:string,action:string,resource:string,id:string,metadata:Record<string,unknown>={}){
 const {error}=await db.from("audit_logs").insert({actor_profile_id:actor,action,resource_type:resource,resource_id:id,metadata});
 if(error)throw error;
}
function validateSection(sectionKey:string,incoming:unknown){
 const definition=FOUNDER_CONFIG_SECTIONS.find(item=>item.key===sectionKey);
 if(!definition||!incoming||typeof incoming!=="object"||Array.isArray(incoming))return null;
 const source=incoming as Record<string,unknown>;
 const value:Record<string,string|number|boolean>={...FOUNDER_CONFIG_DEFAULTS[sectionKey as FounderConfigSection]};
 for(const field of definition.fields){
  if(field.readOnly)continue;
  const raw=source[field.key];
  if(field.type==="toggle"){
   if(typeof raw!=="boolean")return null;
   value[field.key]=raw;
  }else if(field.type==="number"){
   const number=Number(raw);
   if(!Number.isInteger(number)||number<(field.min??0)||number>(field.max??100000))return null;
   value[field.key]=number;
  }else if(field.type==="select"){
   if(typeof raw!=="string"||!field.options?.some(option=>option.value===raw))return null;
   value[field.key]=raw;
  }else{
   if(typeof raw!=="string"||raw.length>(field.max??250))return null;
   if(field.type==="email"&&raw&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw))return null;
   if(field.type==="url"&&raw){try{const parsed=new URL(raw);if(!["https:","http:"].includes(parsed.protocol))return null;}catch{return null;}}
   value[field.key]=raw.trim();
  }
 }
 return value;
}
export async function GET(){
 try{
  const {profile}=await founder();const db=createSupabaseAdminClient();
  const [settings,history,snapshots,requests]=await Promise.all([
   db.from("founder_configuration").select("config_key,config_value,updated_at").order("config_key"),
   db.from("founder_configuration_history").select("id,config_key,previous_value,new_value,changed_by,reason,change_type,created_at").order("created_at",{ascending:false}).limit(40),
   db.from("founder_configuration_snapshots").select("id,label,created_by,created_at").order("created_at",{ascending:false}).limit(20),
   db.from("founder_configuration_change_requests").select("id,config_key,proposed_value,previous_value,reason,status,requested_by,created_at").eq("status","pending").order("created_at",{ascending:false}).limit(30)
  ]);
  for(const result of [settings,history,snapshots,requests])if(result.error)throw result.error;
  const configuration={...FOUNDER_CONFIG_DEFAULTS} as Record<string,unknown>;
  for(const row of settings.data??[])if(sectionKeys.has(row.config_key))configuration[row.config_key]={
   ...(FOUNDER_CONFIG_DEFAULTS[row.config_key as FounderConfigSection]),...(row.config_value as Record<string,unknown>)
  };
  const env={
   supabase:!!(process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL)&&!!(process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY),
   firebase:!!(process.env.FIREBASE_ADMIN_PROJECT_ID&&process.env.FIREBASE_ADMIN_CLIENT_EMAIL&&process.env.FIREBASE_ADMIN_PRIVATE_KEY),
   email:!!(process.env.RESEND_API_KEY||process.env.SENDGRID_API_KEY),
   sms:!!(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN),
   mpesa:!!(process.env.MPESA_CONSUMER_KEY&&process.env.MPESA_CONSUMER_SECRET),
   sparkAiDeploymentGate:process.env.SPARK_AI_ENABLED==="true",
   aiGatewayAuth:!!(process.env.AI_GATEWAY_API_KEY||process.env.VERCEL_OIDC_TOKEN)
  };
  return NextResponse.json({configuration,history:history.data??[],snapshots:snapshots.data??[],requests:requests.data??[],environment:env,founderId:profile.id});
 }catch(error){return fail(error);}
}
export async function PATCH(request:Request){
 try{
  const {profile}=await founder();const body=await request.json() as {section?:string;value?:unknown;reason?:string};
  const section=String(body.section??"");const reason=String(body.reason??"").trim();
  if(!sectionKeys.has(section))return NextResponse.json({error:"Select a valid configuration section."},{status:400});
  if(reason.length<10||reason.length>500)return NextResponse.json({error:"Provide a change reason between 10 and 500 characters."},{status:400});
  const value=validateSection(section,body.value);
  if(!value)return NextResponse.json({error:"One or more configuration values are invalid. Check the allowed values and ranges."},{status:400});
  const db=createSupabaseAdminClient();
  const {data:current,error:readError}=await db.from("founder_configuration").select("config_value").eq("config_key",section).maybeSingle();
  if(readError)throw readError;
  const previous=(current?.config_value as Record<string,unknown>|null)??FOUNDER_CONFIG_DEFAULTS[section as FounderConfigSection];
  if(sensitiveKeys.has(section)){
   const {data,error}=await db.from("founder_configuration_change_requests").insert({config_key:section,proposed_value:value,previous_value:previous,reason,requested_by:profile.id}).select("id").single();
   if(error)throw error;
   await audit(db,profile.id,"founder_configuration_change_requested","founder_configuration_change_requests",data.id,{config_key:section,reason});
   return NextResponse.json({success:true,pendingApproval:true,message:"Sensitive change submitted to the Founder approval queue.",requestId:data.id},{status:202});
  }
  const {data,error}=await db.rpc("save_founder_configuration",{p_config_key:section,p_config_value:value,p_actor:profile.id,p_reason:reason});
  if(error)throw error;
  if((data as {status?:string})?.status!=="saved")return NextResponse.json({error:"Configuration was not saved. Check the values and try again."},{status:400});
  return NextResponse.json({success:true,pendingApproval:false,message:"Configuration saved and recorded in the change history."});
 }catch(error){return fail(error);}
}
export async function POST(request:Request){
 try{
  const {profile}=await founder();const body=await request.json() as {action?:string;label?:string;snapshotId?:string;requestId?:string;decision?:string;reason?:string};
  const action=String(body.action??"");const db=createSupabaseAdminClient();
  if(action==="snapshot"){
   const label=String(body.label??"").trim();
   if(label.length<3||label.length>100)return NextResponse.json({error:"Snapshot label must be between 3 and 100 characters."},{status:400});
   const {data:rows,error}=await db.from("founder_configuration").select("config_key,config_value");
   if(error)throw error;
   const snapshot={...FOUNDER_CONFIG_DEFAULTS} as Record<string,unknown>;
   for(const row of rows??[])if(sectionKeys.has(row.config_key))snapshot[row.config_key]={...FOUNDER_CONFIG_DEFAULTS[row.config_key as FounderConfigSection],...(row.config_value as Record<string,unknown>)};
   const {data,error:insertError}=await db.from("founder_configuration_snapshots").insert({label,snapshot,created_by:profile.id}).select("id,label,created_at").single();
   if(insertError)throw insertError;
   await audit(db,profile.id,"founder_configuration_snapshot_created","founder_configuration_snapshots",data.id,{label});
   return NextResponse.json({success:true,snapshot:data},{status:201});
  }
  if(action==="restore_snapshot"){
   const snapshotId=String(body.snapshotId??"");const reason=String(body.reason??"").trim();
   if(!uuid.test(snapshotId)||reason.length<10||reason.length>500)return NextResponse.json({error:"Select a snapshot and provide a restore reason between 10 and 500 characters."},{status:400});
   const {data:snapshot,error}=await db.from("founder_configuration_snapshots").select("snapshot,label").eq("id",snapshotId).maybeSingle();
   if(error)throw error;if(!snapshot)return NextResponse.json({error:"Snapshot not found."},{status:404});
   const {data,error:insertError}=await db.from("founder_configuration_change_requests").insert({config_key:"*",proposed_value:snapshot.snapshot,reason,requested_by:profile.id}).select("id").single();
   if(insertError)throw insertError;
   await audit(db,profile.id,"founder_configuration_restore_requested","founder_configuration_change_requests",data.id,{snapshot_id:snapshotId,label:snapshot.label});
   return NextResponse.json({success:true,pendingApproval:true,requestId:data.id,message:"Snapshot restoration submitted for explicit approval."},{status:202});
  }
  if(action==="decision"){
   const requestId=String(body.requestId??"");const decision=String(body.decision??"");
   if(!uuid.test(requestId)||!["approved","rejected"].includes(decision))return NextResponse.json({error:"Invalid approval decision."},{status:400});
   const {data,error}=await db.rpc("approve_founder_configuration_request",{p_request_id:requestId,p_actor:profile.id,p_decision:decision});
   if(error)throw error;
   const status=(data as {status?:string})?.status;
   if(status!==decision)return NextResponse.json({error:status==="not_pending"?"This request has already been reviewed.":"The configuration request could not be processed."},{status:409});
   return NextResponse.json({success:true,message:decision==="approved"?"Configuration change approved and applied.":"Configuration change rejected."});
  }
  return NextResponse.json({error:"Unsupported Founder settings action."},{status:400});
 }catch(error){return fail(error);}
}

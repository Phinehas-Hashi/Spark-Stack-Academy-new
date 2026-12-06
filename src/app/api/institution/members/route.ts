import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { requireInstitutionPermission } from "@/lib/institution/permissions";
export const runtime = "nodejs";
export async function POST(request:Request){
 try{
  const {profile}=await requireAcademyUser(["institution_owner","institution_staff"]);
  const maintenance=await getMaintenanceBlock(profile,"institution_management","critical_write");
  if(maintenance)return NextResponse.json({error:maintenance.message,maintenance},{status:503});
  const body=await request.json() as {institutionId?:string;email?:string;member_role?:string};
  const institutionId=String(body.institutionId||"");
  const email=String(body.email??"").trim().toLowerCase();
  if(!/^[0-9a-f-]{36}$/i.test(institutionId)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||body.member_role!=="student")
   return NextResponse.json({error:"Enter a valid student email and select an institution workspace."},{status:400});
  const {db}=await requireInstitutionPermission(profile.id,institutionId,"students.link");
  const {data:target,error:lookupError}=await db.from("profiles").select("id,email,role,account_status,full_name").eq("email",email).maybeSingle();
  if(lookupError)throw lookupError;
  if(!target)return NextResponse.json({error:"No Academy account exists for this email. The student must register first."},{status:404});
  if(target.account_status!=="active"||target.role!=="student")return NextResponse.json({error:"Only an active Academy student can be linked directly."},{status:409});
  const {data:existing,error:existingError}=await db.from("institution_members").select("status").eq("institution_id",institutionId).eq("profile_id",target.id).maybeSingle();
  if(existingError)throw existingError;
  if(existing)return NextResponse.json({error:existing.status==="active"?"This account is already an active member of your institution.":`A previous membership exists with status "${existing.status}". Ask an institution owner to review it before restoring access.`},{status:409});
  const {error:upsertError}=await db.from("institution_members").upsert({institution_id:institutionId,profile_id:target.id,member_role:"student",status:"active"},{onConflict:"institution_id,profile_id"});
  if(upsertError)throw upsertError;
  const {error:auditError}=await db.from("audit_logs").insert({actor_profile_id:profile.id,action:"institution_member_added",resource_type:"institution_members",resource_id:target.id,metadata:{institution_id:institutionId,member_role:"student",email:target.email}});
  if(auditError)throw auditError;
  return NextResponse.json({success:true,member:{name:target.full_name,email:target.email,role:"student"}});
 }catch(error){
  const message=error instanceof Error?error.message:"";
  const status=message==="UNAUTHENTICATED"?401:message==="INSTITUTION_SELECTION_REQUIRED"?400:message==="INSTITUTION_ACCESS_DENIED"||message==="INSTITUTION_PERMISSION_DENIED"||message==="FORBIDDEN"?403:500;
  return NextResponse.json({error:status===403?"You do not have permission to link students in this institution.":status===400?"Select an institution workspace.":"Unable to link student."},{status});
 }
}

import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { requireInstitutionPermission, hasInstitutionPermission } from "@/lib/institution/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
export const runtime = "nodejs";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const roles = new Set(["admin","department_manager","finance_manager","moderator","instructor","staff","student"]);
const accessError = (error:unknown) => {
 const message=error instanceof Error?error.message:"";
 if(message==="FORBIDDEN"||message==="INSTITUTION_ACCESS_DENIED"||message==="INSTITUTION_PERMISSION_DENIED")return {status:403,error:"You do not have permission to manage invitations in this workspace."};
 if(message==="INSTITUTION_SELECTION_REQUIRED")return {status:400,error:"Select an institution workspace."};
 if(message==="UNAUTHENTICATED")return {status:401,error:"Sign in to manage institution invitations."};
 if(message==="ACCOUNT_NOT_ACTIVE")return {status:403,error:"Your Academy account is not active."};
 return {status:500,error:"The institution invitation service is unavailable."};
};

export async function GET(request:Request){
 try{
  const {profile}=await requireAcademyUser(["institution_owner","institution_staff"]);
  const institutionId=new URL(request.url).searchParams.get("institutionId")||"";
  const {db}=await requireInstitutionPermission(profile.id,institutionId,"members.read");
  const {data,error}=await db.from("institution_invitations")
    .select("id,email,member_role,invited_by,expires_at,accepted_at,revoked_at,created_at")
    .eq("institution_id",institutionId).order("created_at",{ascending:false}).limit(100);
  if(error)throw error;
  return NextResponse.json({invitations:data??[]});
 }catch(error){const result=accessError(error);return NextResponse.json({error:result.error},{status:result.status});}
}

export async function POST(request:Request){
 try{
  const {profile}=await requireAcademyUser(["institution_owner","institution_staff"]);
  const maintenance=await getMaintenanceBlock(profile,"institution_management","critical_write");
  if(maintenance)return NextResponse.json({error:maintenance.message,maintenance},{status:503});
  const body=await request.json() as {institutionId?:string;email?:string;memberRole?:string};
  const institutionId=String(body.institutionId||"");
  const email=String(body.email||"").trim().toLowerCase();
  const memberRole=String(body.memberRole||"");
  if(!/^[0-9a-f-]{36}$/i.test(institutionId)||!emailPattern.test(email)||email.length>254||!roles.has(memberRole)){
   return NextResponse.json({error:"Enter a valid email, choose an institution role and select a workspace."},{status:400});
  }
  const {db,membership}=await requireInstitutionPermission(profile.id,institutionId,"members.invite");
  if(memberRole==="admin"&&!hasInstitutionPermission(membership.member_role,"members.invite_admin")){
   return NextResponse.json({error:"Only the institution owner can invite an administrator."},{status:403});
  }
  const token=randomBytes(32).toString("base64url");
  const tokenHash=createHash("sha256").update(token).digest("hex");
  const expiresAt=new Date(Date.now()+7*24*60*60*1000).toISOString();
  const {data,error}=await db.rpc("create_institution_invitation",{
   p_institution_id:institutionId,p_email:email,p_member_role:memberRole,p_token_hash:tokenHash,
   p_expires_at:expiresAt,p_actor_profile_id:profile.id
  });
  if(error)throw error;
  const result=data as {status?:string;invitation_id?:string};
  const messages:Record<string,string>={
   forbidden:"You do not have permission to issue this invitation.",
   forbidden_role:"Only the institution owner can invite an administrator.",
   invalid_role:"That institution role is not available.",
   institution_not_approved:"The institution must be approved before workforce invitations can be issued.",
   target_not_found:"No active Academy account exists for this email. Ask the person to register first.",
   role_mismatch:"The selected institution role does not match the person's Academy account type.",
   already_member:"This person is already an active member of this institution."
  };
  if(result.status!=="created")return NextResponse.json({error:messages[result.status||""]||"The invitation could not be created."},{status:result.status==="forbidden"||result.status==="forbidden_role"?403:409});
  const inviteUrl=new URL("/institution/invite/accept",request.url);
  inviteUrl.searchParams.set("token",token);
  return NextResponse.json({success:true,invitationId:result.invitation_id,email,memberRole,expiresAt,inviteUrl:inviteUrl.toString()},{status:201});
 }catch(error){
  const result=accessError(error);
  console.error("Institution invitation creation failed:",error instanceof Error?error.message:"Unknown error");
  return NextResponse.json({error:result.error},{status:result.status});
 }
}

export async function DELETE(request:Request){
 try{
  const {profile}=await requireAcademyUser(["institution_owner","institution_staff"]);
  const maintenance=await getMaintenanceBlock(profile,"institution_management","critical_write");
  if(maintenance)return NextResponse.json({error:maintenance.message,maintenance},{status:503});
  const body=await request.json() as {institutionId?:string;invitationId?:string};
  const institutionId=String(body.institutionId||"");
  const invitationId=String(body.invitationId||"");
  if(!/^[0-9a-f-]{36}$/i.test(institutionId)||!/^[0-9a-f-]{36}$/i.test(invitationId))return NextResponse.json({error:"Select a valid invitation."},{status:400});
  const {db}=await requireInstitutionPermission(profile.id,institutionId,"members.revoke");
  const {data:selectedInvitation,error:selectedError}=await db.from("institution_invitations")
    .select("id,member_role").eq("id",invitationId).eq("institution_id",institutionId).maybeSingle();
  if(selectedError)throw selectedError;
  if(!selectedInvitation)return NextResponse.json({error:"This invitation does not belong to the selected institution workspace."},{status:404});
  if(selectedInvitation.member_role==="admin"){
   const {membership}=await requireInstitutionPermission(profile.id,institutionId,"members.invite_admin");
   if(!hasInstitutionPermission(membership.member_role,"members.invite_admin"))return NextResponse.json({error:"Only the owner can revoke an administrator invitation."},{status:403});
  }
  const {data,error}=await db.rpc("revoke_institution_invitation",{p_invitation_id:invitationId,p_actor_profile_id:profile.id});
  if(error)throw error;
  const result=data as {status?:string};
  if(result.status!=="revoked")return NextResponse.json({error:result.status==="forbidden_role"?"Only the owner can revoke an administrator invitation.":result.status==="not_pending"?"This invitation is no longer pending.":"Invitation not found or access denied."},{status:409});
  return NextResponse.json({success:true});
 }catch(error){
  const result=accessError(error);
  console.error("Institution invitation revocation failed:",error instanceof Error?error.message:"Unknown error");
  return NextResponse.json({error:result.error},{status:result.status});
 }
}

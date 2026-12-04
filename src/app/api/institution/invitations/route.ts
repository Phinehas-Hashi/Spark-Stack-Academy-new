import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
export const runtime = "nodejs";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const roles = new Set(["admin","moderator","instructor","staff","student"]);

async function authorize(profileId:string,institutionId:string){
 const db=createSupabaseAdminClient();
 const {data:membership,error}=await db.from("institution_members").select("member_role").eq("institution_id",institutionId).eq("profile_id",profileId).eq("status","active").maybeSingle();
 if(error)throw error;
 if(!membership||!["owner","admin"].includes(membership.member_role))return {db,role:null};
 return {db,role:membership.member_role as string};
}
export async function GET(request:Request){
 try{
  const {profile}=await requireAcademyUser(["institution_owner","institution_staff"]);
  const institutionId=new URL(request.url).searchParams.get("institutionId")||"";
  if(!/^[0-9a-f-]{36}$/i.test(institutionId))return NextResponse.json({error:"Select an institution workspace."},{status:400});
  const {db,role}=await authorize(profile.id,institutionId);
  if(!role)return NextResponse.json({error:"You cannot manage invitations for this institution."},{status:403});
  const {data,error}=await db.from("institution_invitations").select("id,email,member_role,invited_by,expires_at,accepted_at,revoked_at,created_at").eq("institution_id",institutionId).order("created_at",{ascending:false}).limit(100);
  if(error)throw error;
  return NextResponse.json({invitations:data??[]});
 }catch(error){
  const message=error instanceof Error?error.message:"";
  return NextResponse.json({error:message==="FORBIDDEN"?"Institution access is required.":"Invitations could not be loaded."},{status:message==="FORBIDDEN"?403:401});
 }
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
  const {db,role}=await authorize(profile.id,institutionId);
  if(!role)return NextResponse.json({error:"You cannot invite members to this institution."},{status:403});
  if(memberRole==="admin"&&role!=="owner")return NextResponse.json({error:"Only the institution owner can invite an administrator."},{status:403});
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
  const message=error instanceof Error?error.message:"";
  console.error("Institution invitation creation failed:",message||"Unknown error");
  return NextResponse.json({error:message==="FORBIDDEN"?"Institution access is required.":"The invitation could not be created."},{status:message==="FORBIDDEN"?403:500});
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
  const {db,role}=await authorize(profile.id,institutionId);
  if(!role)return NextResponse.json({error:"You cannot revoke invitations for this institution."},{status:403});
  const {data: selectedInvitation,error: selectedError}=await db.from("institution_invitations").select("id").eq("id",invitationId).eq("institution_id",institutionId).maybeSingle();
  if(selectedError)throw selectedError;
  if(!selectedInvitation)return NextResponse.json({error:"This invitation does not belong to the selected institution workspace."},{status:404});
  const {data,error}=await db.rpc("revoke_institution_invitation",{p_invitation_id:invitationId,p_actor_profile_id:profile.id});
  if(error)throw error;
  const result=data as {status?:string};
  if(result.status!=="revoked")return NextResponse.json({error:result.status==="forbidden_role"?"Only the owner can revoke an administrator invitation.":result.status==="not_pending"?"This invitation is no longer pending.":"Invitation not found or access denied."},{status:409});
  return NextResponse.json({success:true});
 }catch(error){
  const message=error instanceof Error?error.message:"";
  console.error("Institution invitation revocation failed:",message||"Unknown error");
  return NextResponse.json({error:message==="FORBIDDEN"?"Institution access is required.":"The invitation could not be revoked."},{status:message==="FORBIDDEN"?403:500});
 }
}

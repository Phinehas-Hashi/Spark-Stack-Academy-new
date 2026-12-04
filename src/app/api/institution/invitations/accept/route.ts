import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime="nodejs";
export async function POST(request:Request){
 try{
  const {profile,identity}=await requireAcademyUser();
  const body=await request.json() as {token?:string};
  const token=String(body.token||"");
  if(!/^[A-Za-z0-9_-]{40,60}$/.test(token))return NextResponse.json({error:"This invitation link is invalid."},{status:400});
  const email=identity.email?.trim().toLowerCase();
  if(identity.email_verified!==true||!email||email!==profile.email?.trim().toLowerCase())return NextResponse.json({error:"Verify your Academy email address and sign in with the invited account."},{status:403});
  const tokenHash=createHash("sha256").update(token).digest("hex");
  const db=createSupabaseAdminClient();
  const {data,error}=await db.rpc("accept_institution_invitation",{p_token_hash:tokenHash,p_profile_id:profile.id,p_email:email});
  if(error)throw error;
  const result=data as {status?:string;institution_id?:string;member_role?:string};
  const messages:Record<string,string>={
   invalid_token:"This invitation link is invalid.",
   already_accepted:"This invitation has already been accepted.",
   already_member:"Your account is already an active member of this institution.",
   revoked:"This invitation was revoked by the institution.",
   expired:"This invitation has expired. Ask the institution owner for a new one.",
   email_mismatch:"Sign in with the exact email address that received this invitation.",
   profile_mismatch:"Your Academy account is not eligible for this invitation.",
   role_mismatch:"Your Academy account type does not match the invited institution role.",
   institution_unavailable:"This institution is not currently approved for member access."
  };
  if(result.status!=="accepted")return NextResponse.json({error:messages[result.status||""]||"The invitation could not be accepted."},{status:409});
  return NextResponse.json({success:true,institutionId:result.institution_id,memberRole:result.member_role});
 }catch(error){
  const message=error instanceof Error?error.message:"";
  return NextResponse.json({error:message==="UNAUTHENTICATED"?"Sign in to the Academy with the invited email address before accepting.":"The invitation could not be accepted."},{status:message==="UNAUTHENTICATED"?401:500});
 }
}

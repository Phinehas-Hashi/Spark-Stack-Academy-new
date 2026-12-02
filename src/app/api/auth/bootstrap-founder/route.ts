import {NextResponse} from "next/server";
import {verifyFirebaseIdToken} from "@/lib/firebase/admin";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
export const runtime="nodejs";
export async function POST(request:Request){
 try{
  const body=await request.json() as {idToken?:string};
  if(!body.idToken)return NextResponse.json({error:"A verified Firebase identity is required."},{status:400});
  const identity=await verifyFirebaseIdToken(body.idToken);
  const email=identity.email?.trim().toLowerCase();
  if(!identity.uid||!email)return NextResponse.json({error:"A verified email address is required."},{status:403});
  const db=createSupabaseAdminClient();
  const {data:existing,error:lookupError}=await db.from("profiles").select("id,role,account_status").eq("firebase_uid",identity.uid).maybeSingle();
  if(lookupError)throw lookupError;
  if(existing){
   if(existing.role!=="founder"||existing.account_status!=="active")return NextResponse.json({error:"This account is not authorised for the private founder portal."},{status:403});
   return NextResponse.json({ok:true,alreadyProvisioned:true});
  }
  const configuredEmail=process.env.FOUNDER_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  if(!configuredEmail||email!==configuredEmail)return NextResponse.json({error:"Founder account provisioning is not enabled for this email."},{status:403});
  const {data:founder,error:founderError}=await db.from("profiles").select("id").eq("role","founder").maybeSingle();
  if(founderError)throw founderError;
  if(founder)return NextResponse.json({error:"A founder account has already been provisioned. Contact the existing founder."},{status:409});
  const {data:profile,error:insertError}=await db.from("profiles").insert({firebase_uid:identity.uid,email,full_name:String((identity as {name?:string}).name??"Spark Stack Founder").slice(0,100),role:"founder",account_status:"active"}).select("id").single();
  if(insertError){if(insertError.code==="23505")return NextResponse.json({error:"Founder account provisioning has already been completed."},{status:409});throw insertError;}
  const {error:auditError}=await db.from("audit_logs").insert({actor_profile_id:profile.id,action:"founder_account_bootstrapped",resource_type:"profiles",resource_id:profile.id,metadata:{email}});
  if(auditError)console.error("Founder bootstrap audit failed:",auditError.message);
  return NextResponse.json({ok:true,created:true},{status:201});
 }catch(error){
  console.error("Founder bootstrap failed:",error instanceof Error?error.message:"Unknown error");
  return NextResponse.json({error:"Founder identity could not be verified. Check the account and server configuration."},{status:503});
 }
}

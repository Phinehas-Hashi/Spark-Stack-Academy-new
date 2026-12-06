import {NextResponse} from "next/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
import {requireAcademyUser} from "@/lib/auth/require-user";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
import {detectVerificationMime} from "@/lib/verification/evidence";

export const runtime="nodejs";
const BUCKET="spark-verification-evidence";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request:Request){
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
 let profile;try{({profile}=await requireAcademyUser());}
 catch{return NextResponse.json({error:"Sign in to complete your verification application."},{status:401});}
 let body:{applicationId?:string};try{body=await request.json();}
 catch{return NextResponse.json({error:"Invalid completion request."},{status:400});}
 const applicationId=String(body.applicationId??"");
 if(!UUID.test(applicationId))return NextResponse.json({error:"Select a valid verification application."},{status:400});

 const db=createSupabaseAdminClient();
 const {data:application,error:appError}=await db.from("verification_applications")
  .select("id,status").eq("id",applicationId).eq("applicant_profile_id",profile.id).maybeSingle();
 if(appError)return NextResponse.json({error:"The application could not be loaded."},{status:500});
 if(!application||!["draft","needs_information"].includes(application.status))
  return NextResponse.json({error:"This application is not awaiting evidence upload."},{status:409});

 const {data:evidence,error:evidenceError}=await db.from("verification_evidence")
  .select("id,storage_path,mime_type,size_bytes,upload_status").eq("application_id",applicationId);
 if(evidenceError)return NextResponse.json({error:"Evidence records could not be loaded."},{status:500});
 if(!evidence?.length||evidence.length>3)return NextResponse.json({error:"Upload one to three supporting documents first."},{status:400});

 for(const item of evidence){
  const {data:file,error:downloadError}=await db.storage.from(BUCKET).download(item.storage_path);
  if(downloadError||!file){
   await db.from("verification_evidence").delete().eq("id",item.id);
   return NextResponse.json({error:"A missing evidence upload was cleared. Upload that document again."},{status:409});
  }
  const bytes=Buffer.from(await file.arrayBuffer());
  if(bytes.byteLength!==item.size_bytes||detectVerificationMime(bytes)!==item.mime_type){
   await db.storage.from(BUCKET).remove([item.storage_path]);
   await db.from("verification_evidence").delete().eq("id",item.id);
   return NextResponse.json({error:"A document failed its integrity check and was removed. Upload it again."},{status:400});
  }
  if(item.upload_status!=="uploaded"){
   const {error:markError}=await db.from("verification_evidence")
    .update({upload_status:"uploaded",uploaded_at:new Date().toISOString()}).eq("id",item.id);
   if(markError)return NextResponse.json({error:"Evidence upload could not be confirmed."},{status:500});
  }
 }

 const now=new Date().toISOString();
 const {error:updateError}=await db.from("verification_applications")
  .update({status:"pending",submitted_at:now,updated_at:now}).eq("id",applicationId);
 if(updateError)return NextResponse.json({error:"The completed application could not be submitted."},{status:500});

 const {error:auditError}=await db.from("audit_logs").insert({
  actor_profile_id:profile.id,
  action:application.status==="draft"?"spark_verification_application_submitted":"spark_verification_application_resubmitted",
  resource_type:"verification_applications",resource_id:applicationId,
  metadata:{evidence_count:evidence.length},
 });
 if(auditError)console.error("Spark Verified submission audit failed:",auditError.message);
 return NextResponse.json({ok:true,applicationId,status:"pending"});
}

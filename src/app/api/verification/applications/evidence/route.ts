import {NextResponse} from "next/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
import {requireAcademyUser} from "@/lib/auth/require-user";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
import {storeVerificationEvidence} from "@/lib/verification/evidence";
export const runtime="nodejs";
const TYPES:Record<string,string[]>={institution:["institution_registration","authorisation_document","supporting_document"],instructor:["identity_document","teaching_credential","supporting_document"],student:["identity_document","enrolment_evidence","supporting_document"]};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request:Request){
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
 let profile;try{({profile}=await requireAcademyUser());}catch{return NextResponse.json({error:"Sign in to upload verification evidence."},{status:401});}
 let form:FormData;try{form=await request.formData();}catch{return NextResponse.json({error:"Invalid evidence upload."},{status:400});}
 const applicationId=String(form.get("applicationId")??""),documentType=String(form.get("documentType")??""),file=form.get("file");
 if(!UUID.test(applicationId)||!(file instanceof File))return NextResponse.json({error:"Select a valid application and document."},{status:400});
 const db=createSupabaseAdminClient(),{data:app,error}=await db.from("verification_applications").select("id,subject_role,status").eq("id",applicationId).eq("applicant_profile_id",profile.id).maybeSingle();
 if(error)return NextResponse.json({error:"The application could not be loaded."},{status:500});
 if(!app||!["draft","needs_information"].includes(app.status))return NextResponse.json({error:"This application is not accepting evidence uploads."},{status:409});
 if(!TYPES[app.subject_role]?.includes(documentType))return NextResponse.json({error:"This document type does not match the verification category."},{status:400});
 const {count,error:countError}=await db.from("verification_evidence").select("id",{count:"exact",head:true}).eq("application_id",applicationId);
 if(countError)return NextResponse.json({error:"Existing evidence could not be checked."},{status:500});
 if((count??0)>=3)return NextResponse.json({error:"An application can contain no more than three documents."},{status:400});
 try{
  const evidence=await storeVerificationEvidence(db,applicationId,file,documentType);
  const {error:auditError}=await db.from("audit_logs").insert({actor_profile_id:profile.id,action:"spark_verification_evidence_uploaded",resource_type:"verification_evidence",resource_id:evidence.id,metadata:{application_id:applicationId,document_type:documentType,size_bytes:evidence.size_bytes}});
  if(auditError)console.error("Verification evidence audit failed:",auditError.message);
  return NextResponse.json({ok:true,evidence:{id:evidence.id,documentType:evidence.document_type,uploadStatus:evidence.upload_status}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"The evidence document could not be uploaded."},{status:400});}
}

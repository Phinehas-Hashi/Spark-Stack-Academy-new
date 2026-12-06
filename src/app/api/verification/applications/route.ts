import {randomUUID} from "node:crypto";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
import {NextResponse} from "next/server";
import {requireAcademyUser} from "@/lib/auth/require-user";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
export const runtime="nodejs";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROLES=["institution","instructor","student"];
async function resolveSubject(profile:{id:string;role:string},role:string,institutionId:string,db:ReturnType<typeof createSupabaseAdminClient>){
 if(!ROLES.includes(role))throw new Error("Select Institution, Instructor or Student verification.");
 if(role==="institution"){
  if(profile.role!=="institution_owner"||!UUID.test(institutionId))throw new Error("Only an institution owner can apply for institution verification.");
  const {data:inst,error}=await db.from("institutions").select("id,created_by").eq("id",institutionId).maybeSingle();
  if(error||!inst)throw new Error("The selected institution could not be found.");
  let owner=inst.created_by===profile.id;
  if(!owner){const {data:m,error:membershipError}=await db.from("institution_members").select("member_role,status").eq("institution_id",institutionId).eq("profile_id",profile.id).maybeSingle();if(membershipError)throw new Error("Institution ownership could not be confirmed.");owner=m?.member_role==="owner"&&m?.status==="active";}
  if(!owner)throw new Error("Only an active institution owner can apply for this institution.");
  return {subjectType:"institution" as const,subjectProfileId:null,subjectInstitutionId:institutionId};
 }
 if(profile.role!==role)throw new Error("Your Academy account role does not match this verification category.");
 return {subjectType:"profile" as const,subjectProfileId:profile.id,subjectInstitutionId:null};
}
export async function GET(){
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
 let profile;try{({profile}=await requireAcademyUser());}catch{return NextResponse.json({error:"Sign in to view your verification applications."},{status:401});}
 const db=createSupabaseAdminClient();
 const {data,error}=await db.from("verification_applications").select("id,subject_type,subject_role,status,applicant_statement,submitted_at,decided_at,updated_at").eq("applicant_profile_id",profile.id).order("updated_at",{ascending:false}).limit(20);
 if(error)return NextResponse.json({error:"Verification applications could not be loaded."},{status:500});
 const ids=(data??[]).map(x=>x.id);
 const [ev,reviews]=await Promise.all([
  ids.length?db.from("verification_evidence").select("id,application_id,document_type,original_filename,mime_type,size_bytes,upload_status,review_status,uploaded_at,created_at").in("application_id",ids):Promise.resolve({data:[],error:null}),
  ids.length?db.from("verification_reviews").select("id,application_id,decision,reason,created_at").in("application_id",ids).order("created_at",{ascending:false}):Promise.resolve({data:[],error:null}),
 ]);
 if(ev.error||reviews.error)return NextResponse.json({error:"Application details could not be loaded."},{status:500});
 return NextResponse.json({applications:(data??[]).map(a=>({...a,
  evidence:(ev.data??[]).filter(e=>e.application_id===a.id),
  latestReview:(reviews.data??[]).find(r=>r.application_id===a.id)??null,
 }))});
}
export async function POST(request:Request){
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
 let profile;try{({profile}=await requireAcademyUser());}catch{return NextResponse.json({error:"Sign in to submit a verification application."},{status:401});}
 let body:{role?:string;institutionId?:string;statement?:string};try{body=await request.json();}catch{return NextResponse.json({error:"Invalid application request."},{status:400});}
 const role=String(body.role??""),statement=String(body.statement??"").trim();
 if(statement.length>2000)return NextResponse.json({error:"The application statement is too long."},{status:400});
 const db=createSupabaseAdminClient();let subject;
 try{subject=await resolveSubject(profile,role,String(body.institutionId??""),db);}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Invalid verification subject."},{status:403});}
 const check=await db.from("verification_records").select("status,expires_at,internally_assigned").match(subject.subjectType==="profile"?{subject_profile_id:subject.subjectProfileId}:{subject_institution_id:subject.subjectInstitutionId}).maybeSingle();
 if(check.error)return NextResponse.json({error:"Current verification status could not be checked."},{status:500});
 if(check.data?.status==="suspended"||check.data?.status==="revoked")return NextResponse.json({error:"This verification record is suspended or revoked. Contact the Founder; a new application cannot override this decision."},{status:409});
 if(check.data?.status==="suspended"||check.data?.status==="revoked")return NextResponse.json({error:"This verification record is restricted. Contact the Academy; a new application cannot bypass a Founder suspension or revocation."},{status:409});
  if(check.data?.status==="verified"&&(check.data.internally_assigned||(check.data.expires_at&&Date.parse(check.data.expires_at)>Date.now()+30*24*60*60*1000)))return NextResponse.json({error:"This account or institution already has active verification. Renewal opens 30 days before expiry."},{status:409});
 const applicationId=randomUUID();
 const {error}=await db.from("verification_applications").insert({id:applicationId,applicant_profile_id:profile.id,subject_type:subject.subjectType,subject_profile_id:subject.subjectProfileId,subject_institution_id:subject.subjectInstitutionId,subject_role:role,status:"draft",applicant_statement:statement});
 if(error)return NextResponse.json({error:error.code==="23505"?"An application is already in progress.":"The verification application could not be created."},{status:error.code==="23505"?409:500});
 return NextResponse.json({ok:true,applicationId,status:"draft",maxDocuments:3,maxFileSizeBytes:4194304},{status:201});
}
export async function PATCH(request:Request){
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
 let profile;try{({profile}=await requireAcademyUser());}catch{return NextResponse.json({error:"Sign in to update your application."},{status:401});}
 let body:{applicationId?:string;statement?:string};try{body=await request.json();}catch{return NextResponse.json({error:"Invalid application update."},{status:400});}
 const id=String(body.applicationId??""),statement=String(body.statement??"").trim();
 if(!UUID.test(id)||statement.length>2000)return NextResponse.json({error:"The application update is invalid."},{status:400});
 const db=createSupabaseAdminClient(),{data:app,error}=await db.from("verification_applications").select("id,status").eq("id",id).eq("applicant_profile_id",profile.id).maybeSingle();
 if(error)return NextResponse.json({error:"The application could not be loaded."},{status:500});
 if(!app||!["draft","needs_information"].includes(app.status))return NextResponse.json({error:"This application cannot be edited."},{status:409});
 const {error:updateError}=await db.from("verification_applications").update({applicant_statement:statement,updated_at:new Date().toISOString()}).eq("id",id);
 if(updateError)return NextResponse.json({error:"The application could not be updated."},{status:500});
 return NextResponse.json({ok:true,applicationId:id,status:app.status});
}

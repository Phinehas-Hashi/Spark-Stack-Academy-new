import { NextRequest, NextResponse } from "next/server";
import { verifyFirebaseIdToken } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getFounderPortalSetting } from "@/lib/founder/portal-settings";
import { academyEmailTemplate, queueAcademyEmail } from "@/lib/email/brevo";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
 try {
  const body=await request.json() as {idToken?:string;fullName?:string;role?:string;expertise?:string|null;country?:string;region?:string;acceptedTerms?:boolean;acceptedPrivacy?:boolean};
  if(!body.idToken||typeof body.fullName!=="string")return NextResponse.json({error:"Missing registration details."},{status:400});
  const fullName=body.fullName.trim().replace(/\s+/g," "),role=body.role,country=typeof body.country==="string"?body.country.trim():"",region=typeof body.region==="string"?body.region.trim().replace(/\s+/g," "):"",expertise=typeof body.expertise==="string"?body.expertise.trim().replace(/\s+/g," "):"";
  if(fullName.length<2||fullName.length>100)return NextResponse.json({error:"Enter a valid full name."},{status:400});
  if(role!=="student"&&role!=="instructor"&&role!=="institution_owner")return NextResponse.json({error:"Choose Student, Instructor or Institution Owner."},{status:400});
  if(!country||country.length>80||region.length<2||region.length>100)return NextResponse.json({error:"A valid country and region are required."},{status:400});
  if(role==="instructor"&&(expertise.length<2||expertise.length>120))return NextResponse.json({error:"Instructor area of expertise is required."},{status:400});
  if(body.acceptedTerms!==true||body.acceptedPrivacy!==true)return NextResponse.json({error:"You must accept the Terms and Conditions and Privacy Policy."},{status:400});
  const identity=await verifyFirebaseIdToken(body.idToken),email=identity.email?.trim().toLowerCase();
  if(role==="institution_owner"&&identity.email_verified!==true)return NextResponse.json({error:"Verify your email address before creating an institution owner profile."},{status:403});
  if(!email)return NextResponse.json({error:"A valid email address is required."},{status:400});
  const db=createSupabaseAdminClient();const{data:existing,error:lookupError}=await db.from("profiles").select("id,role,account_status").eq("firebase_uid",identity.uid).maybeSingle();
  if(lookupError){console.error("Registration profile lookup failed:",lookupError.message);return NextResponse.json({error:"We could not verify your Academy profile. Please try again."},{status:503});}
  if(existing){if(existing.role!==role)return NextResponse.json({error:"An Academy profile already exists with a different account type. Please sign in instead."},{status:409});if(existing.account_status!=="active")return NextResponse.json({error:existing.role==="instructor"&&existing.account_status==="pending"?"Your instructor application is awaiting Academy review.":"This Academy account is not active. Contact support."},{status:403});return NextResponse.json({ok:true,role:existing.role,accountStatus:existing.account_status,recovered:true},{status:200});}
  const registrationSetting = role === "student" ? "studentRegistrationEnabled"
    : role === "instructor" ? "instructorApplicationsEnabled" : "institutionApplicationsEnabled";
  try {
   if (!(await getFounderPortalSetting(registrationSetting))) {
    const message = role === "student" ? "Student registration is temporarily closed."
      : role === "instructor" ? "Instructor applications are temporarily closed."
      : "Institution applications are temporarily closed.";
    return NextResponse.json({ error: message }, { status: 403 });
   }
  } catch (settingError) {
   console.error("Founder registration policy lookup failed:", settingError instanceof Error ? settingError.message : "Unknown error");
   return NextResponse.json({ error: "Registration is temporarily unavailable. Please try again." }, { status: 503 });
  }
  const accountStatus=role==="instructor"?"pending":"active";
  const{error:insertError}=await db.from("profiles").insert({firebase_uid:identity.uid,email,full_name:fullName,role,account_status:accountStatus,country,region,instructor_expertise:role==="instructor"?expertise:null,location_locked_at:new Date().toISOString(),terms_accepted_at:new Date().toISOString(),privacy_accepted_at:new Date().toISOString()});
  if(insertError){console.error("Registration profile creation failed:",insertError.message);return NextResponse.json({error:"Your Academy profile could not be created. Please try again."},{status:503});}
  try {
   const title = role === "instructor" ? "Instructor application received" : "Welcome to Spark Stack Academy";
   const message = role === "instructor"
    ? `Hello ${fullName}, your instructor application has been received. Our Academy team will review your profile and notify you of the decision.`
    : `Hello ${fullName}, your Spark Stack Academy account is ready. Sign in to explore courses, enrolments and your learning workspace.`;
   const template = academyEmailTemplate(title, message);
   await queueAcademyEmail({ to: email, firebaseUid: identity.uid, category: "transactional", subject: title, ...template, dedupeKey: `registration:${identity.uid}` });
  } catch (emailError) {
   console.error("Registration email could not be queued:", emailError instanceof Error ? emailError.message : "Unknown error");
  }
  return NextResponse.json({ok:true,role,accountStatus},{status:201});
 }catch(error){console.error("Registration request failed:",error instanceof Error?error.message:"Unknown error");return NextResponse.json({error:"The registration service is temporarily unavailable. Your Firebase account may already exist; retry registration or sign in."},{status:503});}
}
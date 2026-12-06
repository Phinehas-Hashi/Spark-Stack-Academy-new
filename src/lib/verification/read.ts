import "server-only";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
import {isSparkVerifiedActive,type SparkVerifiedRole,type VerificationPublicState} from "@/lib/verification/types";

export async function getProfileSparkVerification(profileId:string,role:string):Promise<VerificationPublicState|null>{
 if(!["founder","admin","instructor","student"].includes(role))return null;
 try{
  const db=createSupabaseAdminClient();
  const {data,error}=await db.from("verification_records").select("subject_role,status,internally_assigned,expires_at")
   .eq("subject_profile_id",profileId).maybeSingle();
  if(error||!data)return null;
  const state:VerificationPublicState={
   role:role as SparkVerifiedRole,
   status:data.status as VerificationPublicState["status"],
   basicExpiresAt:data.expires_at,
   internallyAssigned:data.internally_assigned,
  };
  return isSparkVerifiedActive(state)?state:null;
 }catch{return null;}
}

export async function getInstitutionSparkVerification(institutionId:string):Promise<VerificationPublicState|null>{
 try{
  const db=createSupabaseAdminClient();
  const {data,error}=await db.from("verification_records").select("status,expires_at")
   .eq("subject_institution_id",institutionId).maybeSingle();
  if(error||!data)return null;
  const state:VerificationPublicState={role:"institution",status:data.status as VerificationPublicState["status"],basicExpiresAt:data.expires_at};
  return isSparkVerifiedActive(state)?state:null;
 }catch{return null;}
}

import "server-only";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
import {isSparkVerifiedActive,type SparkVerifiedRole,type VerificationPublicState} from "@/lib/verification/types";
import {isSparkVerifiedEnabled} from "@/lib/verification/feature-flag";

export async function getProfileSparkVerification(profileId:string,role:string):Promise<VerificationPublicState|null>{
 if(!isSparkVerifiedEnabled())return null;
 if(!["founder","admin","instructor","student"].includes(role))return null;
 try{
  const db=createSupabaseAdminClient();
  const [{data,error},{data:plus,error:plusError}]=await Promise.all([
   db.from("verification_records").select("subject_role,status,internally_assigned,expires_at")
    .eq("subject_profile_id",profileId).maybeSingle(),
   db.from("verification_entitlements").select("ends_at").eq("subject_type","profile")
    .eq("subject_profile_id",profileId).eq("benefit_code","verified_plus").eq("source","plus")
    .eq("status","active").gt("ends_at",new Date().toISOString()).order("ends_at",{ascending:false}).limit(1).maybeSingle(),
  ]);
  if(error||plusError||!data)return null;
  const state:VerificationPublicState={
   role:role as SparkVerifiedRole,
   status:data.status as VerificationPublicState["status"],
   basicExpiresAt:data.expires_at,
   plusExpiresAt:plus?.ends_at??null,
   internallyAssigned:data.internally_assigned,
  };
  return isSparkVerifiedActive(state)?state:null;
 }catch{return null;}
}

export async function getInstitutionSparkVerification(institutionId:string):Promise<VerificationPublicState|null>{
 if(!isSparkVerifiedEnabled())return null;
 try{
  const db=createSupabaseAdminClient();
  const [{data,error},{data:plus,error:plusError}]=await Promise.all([
   db.from("verification_records").select("status,expires_at")
    .eq("subject_institution_id",institutionId).maybeSingle(),
   db.from("verification_entitlements").select("ends_at").eq("subject_type","institution")
    .eq("subject_institution_id",institutionId).eq("benefit_code","verified_plus").eq("source","plus")
    .eq("status","active").gt("ends_at",new Date().toISOString()).order("ends_at",{ascending:false}).limit(1).maybeSingle(),
  ]);
  if(error||plusError||!data)return null;
  const state:VerificationPublicState={role:"institution",status:data.status as VerificationPublicState["status"],basicExpiresAt:data.expires_at,plusExpiresAt:plus?.ends_at??null};
  return isSparkVerifiedActive(state)?state:null;
 }catch{return null;}
}

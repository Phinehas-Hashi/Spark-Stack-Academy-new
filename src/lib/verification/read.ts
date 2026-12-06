import "server-only";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
import {isSparkVerifiedActive,type SparkVerifiedRole,type VerificationPublicState} from "@/lib/verification/types";
import {isSparkVerifiedEnabled} from "@/lib/verification/feature-flag";

export async function getProfilesSparkVerification(profileIds:string[],role:string):Promise<Map<string,VerificationPublicState>>{
 const result=new Map<string,VerificationPublicState>();
 if(!isSparkVerifiedEnabled()||![ "founder","admin","instructor","student" ].includes(role))return result;
 const ids=[...new Set(profileIds.filter(id=>typeof id==="string"&&id.length>0))].slice(0,500);
 if(!ids.length)return result;
 try{
  const db=createSupabaseAdminClient();
  const [{data:records,error},{data:entitlements,error:entitlementError}]=await Promise.all([
   db.from("verification_records").select("subject_profile_id,subject_role,status,internally_assigned,expires_at")
    .in("subject_profile_id",ids),
   db.from("verification_entitlements").select("subject_profile_id,ends_at")
    .eq("subject_type","profile").in("subject_profile_id",ids).eq("benefit_code","verified_plus")
    .eq("source","plus").eq("status","active").gt("ends_at",new Date().toISOString())
    .order("ends_at",{ascending:false}),
  ]);
  if(error||entitlementError)return result;
  const plusExpiry=new Map<string,string>();
  for(const entitlement of entitlements??[]){
   if(entitlement.subject_profile_id&&!plusExpiry.has(entitlement.subject_profile_id)&&entitlement.ends_at){
    plusExpiry.set(entitlement.subject_profile_id,entitlement.ends_at);
   }
  }
  for(const record of records??[]){
   if(!record.subject_profile_id)continue;
   const state:VerificationPublicState={
    role:role as SparkVerifiedRole,
    status:record.status as VerificationPublicState["status"],
    basicExpiresAt:record.expires_at,
    plusExpiresAt:plusExpiry.get(record.subject_profile_id)??null,
    internallyAssigned:record.internally_assigned,
   };
   if(isSparkVerifiedActive(state))result.set(record.subject_profile_id,state);
  }
  return result;
 }catch{return result;}
}

export async function getProfileSparkVerification(profileId:string,role:string):Promise<VerificationPublicState|null>{
 const results=await getProfilesSparkVerification([profileId],role);
 return results.get(profileId)??null;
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

export async function getInstitutionsSparkVerification(institutionIds:string[]):Promise<Map<string,VerificationPublicState>>{
 const result=new Map<string,VerificationPublicState>();
 if(!isSparkVerifiedEnabled())return result;
 const ids=[...new Set(institutionIds.filter(id=>typeof id==="string"&&id.length>0))].slice(0,500);
 if(!ids.length)return result;
 try{
  const db=createSupabaseAdminClient();
  const [{data:records,error},{data:entitlements,error:entitlementError}]=await Promise.all([
   db.from("verification_records").select("subject_institution_id,status,expires_at").in("subject_institution_id",ids),
   db.from("verification_entitlements").select("subject_institution_id,ends_at").eq("subject_type","institution")
    .in("subject_institution_id",ids).eq("benefit_code","verified_plus").eq("source","plus")
    .eq("status","active").gt("ends_at",new Date().toISOString()).order("ends_at",{ascending:false}),
  ]);
  if(error||entitlementError)return result;
  const plusExpiry=new Map<string,string>();
  for(const entitlement of entitlements??[]){
   if(entitlement.subject_institution_id&&!plusExpiry.has(entitlement.subject_institution_id)&&entitlement.ends_at){
    plusExpiry.set(entitlement.subject_institution_id,entitlement.ends_at);
   }
  }
  for(const record of records??[]){
   if(!record.subject_institution_id)continue;
   const state:VerificationPublicState={
    role:"institution",status:record.status as VerificationPublicState["status"],
    basicExpiresAt:record.expires_at,plusExpiresAt:plusExpiry.get(record.subject_institution_id)??null,
   };
   if(isSparkVerifiedActive(state))result.set(record.subject_institution_id,state);
  }
 }catch{return result;}
 return result;
}

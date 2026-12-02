import { NextRequest,NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime="nodejs";
export async function POST(request:NextRequest){
  try{
    const {profile}=await requireAcademyUser();
    const body=await request.json() as {country?:string;region?:string;reason?:string};
    const country=typeof body.country==="string"?body.country.trim():"";
    const region=typeof body.region==="string"?body.region.trim().replace(/\s+/g," "):"";
    const reason=typeof body.reason==="string"?body.reason.trim().replace(/\s+/g," "):"";
    if(!country||country.length>80||region.length<2||region.length>100||reason.length<10||reason.length>1000)
      return NextResponse.json({error:"Provide a valid requested country, region and a reason of at least 10 characters."},{status:400});
    const db=createSupabaseAdminClient();
    const {data:account,error:accountError}=await db.from("profiles").select("country,region,created_at,location_locked_at,location_last_changed_at").eq("id",profile.id).single();
    if(accountError||!account)return NextResponse.json({error:"Could not verify your profile."},{status:503});
    const anchor=account.location_last_changed_at??account.location_locked_at??account.created_at;
    const eligibleAt=new Date(anchor); eligibleAt.setMonth(eligibleAt.getMonth()+3);
    if(Date.now()<eligibleAt.getTime())return NextResponse.json({error:`Location changes are locked until ${eligibleAt.toISOString().slice(0,10)}.`},{status:403,headers:{"Cache-Control":"no-store"}});
    const {data:pending,error:pendingError}=await db.from("profile_location_change_requests").select("id").eq("profile_id",profile.id).eq("status","pending").maybeSingle();
    if(pendingError)return NextResponse.json({error:"Could not check existing requests."},{status:503});
    if(pending)return NextResponse.json({error:"You already have a location-change request awaiting review."},{status:409});
    const {error:insertError}=await db.from("profile_location_change_requests").insert({profile_id:profile.id,current_country:account.country,current_region:account.region,requested_country:country,requested_region:region,reason});
    if(insertError)return NextResponse.json({error:"Your request could not be submitted. Please try again."},{status:503});
    return NextResponse.json({ok:true,message:"Your location-change request has been submitted for review."},{status:201});
  }catch(error){
    const message=error instanceof Error?error.message:"";
    return NextResponse.json({error:message==="UNAUTHENTICATED"?"Please sign in to continue.":"Unable to submit your request."},{status:message==="UNAUTHENTICATED"?401:403});
  }
}

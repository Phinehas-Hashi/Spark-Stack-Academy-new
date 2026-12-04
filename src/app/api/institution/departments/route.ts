import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { requireInstitutionPermission } from "@/lib/institution/permissions";
export const runtime = "nodejs";
function responseError(error:unknown){
 const message=error instanceof Error?error.message:"";
 if(message==="INSTITUTION_SELECTION_REQUIRED")return {status:400,error:"Select an institution workspace."};
 if(message==="INSTITUTION_ACCESS_DENIED"||message==="INSTITUTION_PERMISSION_DENIED"||message==="FORBIDDEN")return {status:403,error:"You do not have permission to access this institution resource."};
 if(message==="UNAUTHENTICATED")return {status:401,error:"Sign in to access institution departments."};
 return {status:500,error:"The institution department service is unavailable."};
}
export async function GET(request:Request){
 try{
  const {profile}=await requireAcademyUser(["institution_owner","institution_staff"]);
  const institutionId=new URL(request.url).searchParams.get("institutionId")||"";
  const {db}=await requireInstitutionPermission(profile.id,institutionId,"departments.read");
  const {data,error}=await db.from("institution_departments")
   .select("id,name,code,description,is_active,created_at")
   .eq("institution_id",institutionId).order("name");
  if(error)throw error;
  return NextResponse.json({departments:data??[]});
 }catch(error){const result=responseError(error);return NextResponse.json({error:result.error},{status:result.status});}
}
export async function POST(request:Request){
 try{
  const {profile}=await requireAcademyUser(["institution_owner","institution_staff"]);
  const body=await request.json() as {institutionId?:string;name?:string;code?:string;description?:string};
  const institutionId=String(body.institutionId||"");
  const {db}=await requireInstitutionPermission(profile.id,institutionId,"departments.manage");
  const maintenance=await getMaintenanceBlock(profile,"institution_management","critical_write");
  if(maintenance)return NextResponse.json({error:maintenance.message,maintenance},{status:503});
  const name=String(body.name??"").trim();
  const code=String(body.code??"").trim().toUpperCase();
  const description=String(body.description??"").trim();
  if(name.length<2||name.length>100||code.length>24||description.length>500)
   return NextResponse.json({error:"Enter a department name and valid optional code and description."},{status:400});
  const {data,error}=await db.from("institution_departments").insert({
   institution_id:institutionId,name,code:code||null,description,created_by:profile.id
  }).select("id,name,code,description,is_active,created_at").single();
  if(error)throw error;
  const {error:auditError}=await db.from("audit_logs").insert({
   actor_profile_id:profile.id,action:"institution_department_created",
   resource_type:"institution_departments",resource_id:data.id,
   metadata:{institution_id:institutionId,name,code}
  });
  if(auditError)throw auditError;
  return NextResponse.json({department:data});
 }catch(error){const result=responseError(error);return NextResponse.json({error:result.error},{status:result.status});}
}

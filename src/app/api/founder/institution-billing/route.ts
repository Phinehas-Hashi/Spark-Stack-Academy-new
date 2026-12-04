import {randomUUID} from "node:crypto";
import {NextResponse} from "next/server";
import {requireAcademyUser} from "@/lib/auth/require-user";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
export const runtime="nodejs";
export async function GET(){
 try{
  await requireAcademyUser(["founder"]);const db=createSupabaseAdminClient();
  const [{data:institutions,error:iError},{data:invoices,error:vError},{data:fees,error:fError}]=await Promise.all([
   db.from("institutions").select("id,name,application_status,billing_cycle,onboarding_fee_paid_at,billing_status,trial_started_at,trial_ends_at").order("name"),
   db.from("institution_invoices").select("id,institution_id,invoice_number,status,total_kes,issued_at,due_at,created_at").order("created_at",{ascending:false}).limit(100),
   db.from("institution_fee_catalog").select("id,fee_key,name,description,fee_type,amount_kes,is_active,is_required").eq("is_active",true).order("fee_type").order("name")
  ]);
  if(iError||vError||fError)throw iError??vError??fError;
  return NextResponse.json({institutions:institutions??[],invoices:invoices??[],fees:fees??[]});
 }catch(error){const message=error instanceof Error?error.message:"Unable to load institution billing";return NextResponse.json({error:message},{status:message==="FORBIDDEN"?403:401});}
}
export async function POST(request:Request){
 let actor:string;try{actor=(await requireAcademyUser(["founder"])).profile.id;}catch{return NextResponse.json({error:"Founder authorization is required."},{status:403});}
 let body:{institutionId?:string;billingCycle?:"monthly"|"annual";includeOnboarding?:boolean;serviceFeeIds?:string[];dueAt?:string;notes?:string};
 try{body=await request.json();}catch{return NextResponse.json({error:"Invalid invoice request."},{status:400});}
 const institutionId=String(body.institutionId??"");const cycle=body.billingCycle;
 if(!/^[0-9a-f-]{36}$/i.test(institutionId)||!["monthly","annual"].includes(String(cycle)))return NextResponse.json({error:"Select an approved institution and billing cycle."},{status:400});
 const db=createSupabaseAdminClient();
 try{
  const {data:institution,error:iError}=await db.from("institutions").select("id,name,application_status,onboarding_fee_paid_at,trial_ends_at").eq("id",institutionId).maybeSingle();
  if(iError||!institution)return NextResponse.json({error:"Institution not found."},{status:404});
  if(institution.application_status!=="approved")return NextResponse.json({error:"Only approved institutions can be invoiced."},{status:409});
  const {data:fees,error:fError}=await db.from("institution_fee_catalog").select("id,fee_key,name,description,fee_type,amount_kes,is_active").eq("is_active",true);
  if(fError)throw fError;
  const active=fees??[];const selected:typeof active=[];
  if(body.includeOnboarding&&!institution.onboarding_fee_paid_at){const item=active.find(f=>f.fee_type==="onboarding");if(item)selected.push(item);}
  const recurring=active.find(f=>f.fee_type===(cycle==="monthly"?"monthly_platform":"annual_platform"));
  if(recurring)selected.push(recurring);
  const requestedServices=Array.isArray(body.serviceFeeIds)?[...new Set(body.serviceFeeIds)].slice(0,20):[];
  for(const id of requestedServices){const item=active.find(f=>f.id===id&&f.fee_type==="service");if(item)selected.push(item);}
  const onboarding=selected.find(f=>f.fee_type==="onboarding");
  if(onboarding){
   const {data:openInvoices,error:openError}=await db.from("institution_invoices").select("id").eq("institution_id",institutionId).in("status",["draft","issued","partially_paid","overdue"]).limit(100);
   if(openError)throw openError;
   const invoiceIds=(openInvoices??[]).map(x=>x.id);
   if(invoiceIds.length){const {data:existingItems,error:itemLookup}=await db.from("institution_invoice_items").select("id").eq("fee_catalog_id",onboarding.id).in("invoice_id",invoiceIds).limit(1);if(itemLookup)throw itemLookup;if(existingItems?.length)return NextResponse.json({error:"An unpaid onboarding charge is already included on an open invoice."},{status:409});}
  }
  if(!selected.length)return NextResponse.json({error:"No matching active fees are configured. Configure the fee catalogue first."},{status:409});
  const billingStart= institution.trial_ends_at && new Date(institution.trial_ends_at)>new Date() ? new Date(institution.trial_ends_at) : new Date();
  const dueAt=body.dueAt?new Date(body.dueAt+"T23:59:59.000Z"):(institution.trial_ends_at&&new Date(institution.trial_ends_at)>new Date()?new Date(institution.trial_ends_at):new Date(Date.now()+14*86400000));
  if(!Number.isFinite(dueAt.getTime())||dueAt.getTime()<Date.now())return NextResponse.json({error:"Invoice due date must be today or later."},{status:400});
  const subtotal=selected.reduce((sum,f)=>sum+Number(f.amount_kes),0);
  if(!Number.isFinite(subtotal)||subtotal<=0)return NextResponse.json({error:"Invoice total must be greater than zero."},{status:400});
  const now=new Date();
  const periodStart=new Date(Date.UTC(billingStart.getUTCFullYear(),billingStart.getUTCMonth(),billingStart.getUTCDate()));
  const nextPeriodStart=cycle==="monthly"
    ?new Date(Date.UTC(periodStart.getUTCFullYear(),periodStart.getUTCMonth()+1,Math.min(periodStart.getUTCDate(),new Date(Date.UTC(periodStart.getUTCFullYear(),periodStart.getUTCMonth()+2,0)).getUTCDate())))
    :new Date(Date.UTC(periodStart.getUTCFullYear()+1,periodStart.getUTCMonth(),Math.min(periodStart.getUTCDate(),new Date(Date.UTC(periodStart.getUTCFullYear()+1,periodStart.getUTCMonth()+1,0)).getUTCDate())));
  const periodEnd=new Date(nextPeriodStart.getTime()-86400000);
  const {data:existingPeriod,error:periodError}=await db.from("institution_invoices").select("id").eq("institution_id",institutionId).eq("period_start",periodStart.toISOString().slice(0,10)).eq("period_end",periodEnd.toISOString().slice(0,10)).in("status",["draft","issued","partially_paid","paid","overdue"]).limit(1).maybeSingle();
  if(periodError)throw periodError;
  if(existingPeriod)return NextResponse.json({error:"An invoice already exists for this institution and billing period."},{status:409});
  const invoiceNumber="SSA-INS-"+now.toISOString().slice(0,10).replaceAll("-","")+"-"+randomUUID().slice(0,8).toUpperCase();
  const {data:invoice,error:invoiceError}=await db.from("institution_invoices").insert({institution_id:institutionId,invoice_number:invoiceNumber,status:"issued",currency:"KES",subtotal_kes:subtotal,total_kes:subtotal,issued_at:now.toISOString(),due_at:dueAt.toISOString(),period_start:periodStart.toISOString().slice(0,10),period_end:periodEnd.toISOString().slice(0,10),notes:String(body.notes??"").trim().slice(0,1000),created_by:actor}).select("id,invoice_number,total_kes,status").single();
  if(invoiceError)throw invoiceError;
  const items=selected.map(f=>({invoice_id:invoice.id,fee_catalog_id:f.id,price_key:["institution_monthly_subscription","institution_annual_subscription"].includes(f.fee_key)?f.fee_key:null,price_amount_snapshot_kes:Number(f.amount_kes),description:f.name+(f.description?" — "+f.description:""),quantity:1,unit_amount_kes:f.amount_kes}));
  const {error:itemError}=await db.from("institution_invoice_items").insert(items);
  if(itemError){await db.from("institution_invoices").delete().eq("id",invoice.id);throw itemError;}
  const {error:updateError}=await db.from("institutions").update({billing_cycle:cycle}).eq("id",institutionId);
  if(updateError)console.error("Institution billing cycle update failed:",updateError.message);
  const {error:auditError}=await db.from("audit_logs").insert({actor_profile_id:actor,action:"founder_institution_invoice_issued",resource_type:"institution_invoices",resource_id:invoice.id,metadata:{institution_id:institutionId,invoice_number:invoiceNumber,total_kes:subtotal,fee_count:items.length}});
  if(auditError)console.error("Institution invoice audit failed:",auditError.message);
  return NextResponse.json({ok:true,invoice,message:"Institution invoice issued."},{status:201});
 }catch(error){console.error("Institution invoice creation failed:",error instanceof Error?error.message:"Unknown error");return NextResponse.json({error:"The institution invoice could not be created."},{status:500});}
}

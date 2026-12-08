import {NextResponse} from "next/server";
import { XDIGITEX_CENTRAL_PAYLINK_ONLY } from "@/lib/payments/xdigitex-paylink";
import {getMaintenanceBlock} from "@/lib/maintenance/guard";
import {requireAcademyUser} from "@/lib/auth/require-user";
import {createSupabaseAdminClient} from "@/lib/supabase/server";
import {persistMpesaStkAcceptance} from "@/lib/payments/submit-stk-checkout";
import {initiateMpesaStk,normalizeKenyanPhone} from "@/lib/payments/mpesa";
export const runtime="nodejs";
export async function POST(request:Request){
  if (XDIGITEX_CENTRAL_PAYLINK_ONLY) {
    return NextResponse.json({ error: "Academy payments now use the central XDigi Pay Link. Return to the purchase page to continue checkout." }, { status: 410 });
  }

 try{
  const {profile}=await requireAcademyUser(["student"]);
  const blocked=await getMaintenanceBlock(profile,"payments","critical_write");
  if(blocked)return NextResponse.json({error:blocked.message},{status:503});
  const body=await request.json() as {quizId?:string;phone?:string;idempotencyKey?:string};
  const quizId=String(body.quizId||""),key=String(body.idempotencyKey||"");
  if(!/^[0-9a-f-]{36}$/i.test(quizId)||!/^[0-9a-f-]{36}$/i.test(key))return NextResponse.json({error:"Invalid assessment checkout."},{status:400});
  let phone:string;try{phone=normalizeKenyanPhone(String(body.phone||""));}catch{return NextResponse.json({error:"Enter a valid Kenyan M-Pesa number."},{status:400});}
  const db=createSupabaseAdminClient();
  const [{data:quiz},{data:stream,error:streamError},{data:providerSetting},{data:prior}] = await Promise.all([
   db.from("quizzes").select("id,title,course_id,is_paid,pricing_key,status").eq("id",quizId).eq("status","published").maybeSingle(),
   db.from("commercial_revenue_streams").select("status,enabled").eq("stream_key","assessments_examinations").maybeSingle(),
   db.from("commercial_settings").select("value").eq("setting_key","payment_providers").maybeSingle(),
   db.from("payment_transactions").select("id,status,provider_checkout_id").eq("idempotency_key",key).eq("payer_id",profile.id).maybeSingle()
  ]);
  if(!quiz||!quiz.is_paid||!quiz.pricing_key)return NextResponse.json({error:"This assessment is not configured for paid access."},{status:409});
  if(streamError||!stream||stream.status!=="active"||!stream.enabled)return NextResponse.json({error:"Assessment payments have not been activated by the Founder."},{status:503});
  const provider=(providerSetting?.value as {mpesa?:{enabled?:boolean;environment?:string;production_enabled?:boolean}}|null)?.mpesa;
  const env=process.env.MPESA_ENVIRONMENT||"sandbox";
  if(!provider?.enabled||provider.environment!==env||(env==="production"&&provider.production_enabled!==true))return NextResponse.json({error:"M-Pesa is not enabled for this environment."},{status:503});
  const {data:courseEnrollment,error:enrollmentError}=await db.from("enrollments").select("id").eq("student_id",profile.id).eq("course_id",quiz.course_id).in("status",["active","completed"]).maybeSingle();
  if(enrollmentError||!courseEnrollment)return NextResponse.json({error:"An active course enrolment is required."},{status:403});
  const {data:price,error:priceError}=await db.from("commercial_price_catalogue").select("amount_kes,status,approved_at").eq("price_key",quiz.pricing_key).maybeSingle();
  if(priceError||!price||price.status!=="approved"||!price.amount_kes)return NextResponse.json({error:"The Founder has not approved a price for this assessment."},{status:409});
  if(prior){if(prior.provider_checkout_id)return NextResponse.json({status:prior.status,checkoutRequestId:prior.provider_checkout_id,reused:true});return NextResponse.json({error:"This checkout key has already been used."},{status:409});}
  const {data:openAttempts,error:openError}=await db.from("payment_transactions").select("id,status,provider_checkout_id")
   .eq("payer_id",profile.id).eq("order_type","assessment").contains("metadata",{quiz_id:quizId})
   .in("status",["initiated","pending"]).order("created_at",{ascending:false}).limit(2);
  if(openError)return NextResponse.json({error:"An earlier assessment payment could not be checked. Do not start another payment."},{status:503});
  if(openAttempts?.length){if(openAttempts.length===1&&openAttempts[0].provider_checkout_id)return NextResponse.json({status:openAttempts[0].status,checkoutRequestId:openAttempts[0].provider_checkout_id,reused:true});return NextResponse.json({error:"An assessment payment is already unresolved. Reconcile it before trying again."},{status:409});}
  const amount=Number(price.amount_kes);
  const {data:payment,error}=await db.from("payment_transactions").insert({payer_id:profile.id,provider:"mpesa",amount_kes:amount,amount_original:amount,currency:"KES",exchange_rate_kes:1,order_type:"assessment",revenue_stream_key:"assessments_examinations",idempotency_key:key,status:"initiated",metadata:{phone_number:phone,quiz_id:quiz.id,price_key:quiz.pricing_key,price_amount_kes:amount,price_approved_at:price.approved_at}}).select("id").single();
  if(error||!payment)return NextResponse.json({error:"Could not create assessment payment."},{status:409});
  try{const result=await initiateMpesaStk({phone,amountKes:amount,accountReference:"SSA"+payment.id.slice(0,8)});
   await persistMpesaStkAcceptance({ db, paymentId: payment.id, response: result });
   return NextResponse.json({status:"pending",checkoutRequestId:result.CheckoutRequestID,message:result.CustomerMessage||"Approve the M-Pesa prompt on your phone."});
  }catch(error){if(error instanceof Error&&(error.message==="PAYMENT_REFERENCE_SAVE_FAILED"||error.message==="MPESA_SUBMISSION_UNKNOWN")){await db.from("payment_transactions").update({failure_code:error.message,updated_at:new Date().toISOString()}).eq("id",payment.id);return NextResponse.json({error:"Safaricom's response could not be confirmed or saved. This attempt is held for reconciliation; do not start another payment."},{status:503});}await db.from("payment_transactions").update({status:"failed",failure_code:"MPESA_REQUEST_FAILED",updated_at:new Date().toISOString()}).eq("id",payment.id);return NextResponse.json({error:"M-Pesa could not start this payment."},{status:502});}
 }catch{return NextResponse.json({error:"Your session could not be verified."},{status:401});}
}

import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("xdigitex_paylink_claims")
      .select("id,payment_transaction_id,payer_id,provider_transaction_id,receipt_storage_path,receipt_original_filename,receipt_mime_type,receipt_size_bytes,customer_note,status,submitted_at,review_note,verified_amount_kes,verified_currency,verified_provider_status,created_at")
      .in("status",["submitted","needs_information"])
      .order("submitted_at",{ascending:true}).limit(250);
    if (error) throw error;
    const paymentIds = [...new Set((data || []).map(x=>x.payment_transaction_id))];
    const payerIds = [...new Set((data || []).map(x=>x.payer_id))];
    const [{data:payments},{data:profiles}] = await Promise.all([
      paymentIds.length ? db.from("payment_transactions").select("id,order_type,amount_kes,currency,metadata,created_at").in("id",paymentIds) : Promise.resolve({data:[]}),
      payerIds.length ? db.from("profiles").select("id,full_name,email").in("id",payerIds) : Promise.resolve({data:[]}),
    ]);
    const paymentMap = new Map((payments||[]).map(x=>[x.id,x]));
    const profileMap = new Map((profiles||[]).map(x=>[x.id,x]));
    const claims = await Promise.all((data||[]).map(async claim=>{
      const {data:signed} = claim.receipt_storage_path
        ? await db.storage.from("xdigitex-payment-receipts").createSignedUrl(claim.receipt_storage_path,60)
        : {data:null};
      return {...claim,receipt_url:signed?.signedUrl||null,
        payment:paymentMap.get(claim.payment_transaction_id)||null,
        payer:profileMap.get(claim.payer_id)||null};
    }));
    return NextResponse.json({claims});
  } catch {
    return NextResponse.json({error:"Founder authorization required."},{status:403});
  }
}

export async function PATCH(request:Request) {
  try {
    const {profile} = await requireAcademyUser(["founder"]);
    const body = await request.json() as {
      claimId?:string; action?:string; note?:string;
      verifiedAmountKes?:number; verifiedCurrency?:string; verifiedProviderStatus?:string;
    };
    const claimId=String(body.claimId||"");
    const action=String(body.action||"");
    const note=String(body.note||"").trim().slice(0,500);
    if(!/^[0-9a-f-]{36}$/i.test(claimId)||!["approve","reject","needs_information"].includes(action)||note.length<8){
      return NextResponse.json({error:"Provide a valid claim, review action and note of at least 8 characters."},{status:400});
    }
    const db=createSupabaseAdminClient();
    const {data,error}=await db.rpc("review_xdigitex_paylink_claim",{
      p_claim_id:claimId,p_actor_id:profile.id,p_action:action,p_note:note,
      p_verified_amount_kes:body.verifiedAmountKes??null,
      p_verified_currency:body.verifiedCurrency??null,
      p_verified_provider_status:body.verifiedProviderStatus??null,
    });
    if(error) throw error;
    return NextResponse.json({success:true,...data});
  } catch(error) {
    const message = error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : error instanceof Error ? error.message : "Payment review failed.";
    return NextResponse.json({error:message},{status:400});
  }
}

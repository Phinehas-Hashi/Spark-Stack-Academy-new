import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const [{data:prices,error},{data:history}] = await Promise.all([
      db.from("commercial_price_catalogue").select("price_key,revenue_stream_key,label,description,amount_kes,currency,billing_unit,status,approved_at").order("revenue_stream_key").order("label"),
      db.from("commercial_price_history").select("id,price_key,previous_amount_kes,new_amount_kes,reason,action,created_at").order("created_at",{ascending:false}).limit(40),
    ]);
    if(error) return NextResponse.json({error:"Pricing catalogue could not be loaded."},{status:500});
    return NextResponse.json({prices:prices??[],history:history??[]});
  } catch {
    return NextResponse.json({error:"Founder authorization is required."},{status:401});
  }
}

export async function POST(request:Request) {
  try {
    const {profile}=await requireAcademyUser(["founder"]);
    const body=await request.json() as {priceKey?:string;amountKes?:number;reason?:string};
    const priceKey=String(body.priceKey||"");
    const amountKes=Number(body.amountKes);
    if(!/^[a-z][a-z0-9_]{2,63}$/.test(priceKey)||!Number.isSafeInteger(amountKes)||amountKes<1||amountKes>10000000)
      return NextResponse.json({error:"Select a catalogue item and enter a valid whole-number KSh price."},{status:400});
    const db=createSupabaseAdminClient();
    const {data,error}=await db.rpc("set_commercial_price",{
      p_price_key:priceKey,p_amount_kes:amountKes,p_founder_id:profile.id,p_reason:String(body.reason||"").slice(0,500)
    });
    if(error){console.error("Commercial price approval failed",error.message);return NextResponse.json({error:"Price could not be approved."},{status:500});}
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({error:"Founder authorization is required."},{status:401});
  }
}

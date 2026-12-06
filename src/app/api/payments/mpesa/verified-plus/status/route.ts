import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  let profile;
  try { ({ profile } = await requireAcademyUser(["student", "instructor", "institution_owner"])); }
  catch { return NextResponse.json({ error: "Your session could not be verified." }, { status: 401 }); }
  const checkoutRequestId = new URL(request.url).searchParams.get("checkoutRequestId");
  if (!checkoutRequestId || checkoutRequestId.length > 120) return NextResponse.json({ error: "Missing checkout reference." }, { status: 400 });
  const { data, error } = await createSupabaseAdminClient().from("payment_transactions")
    .select("status,provider_receipt,paid_at,failure_code,order_type")
    .eq("provider", "mpesa").eq("provider_checkout_id", checkoutRequestId)
    .eq("payer_id", profile.id).eq("order_type", "verification_plus").maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
  return NextResponse.json(data);
}

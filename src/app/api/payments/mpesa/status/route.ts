import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const checkoutRequestId = new URL(request.url).searchParams.get("checkoutRequestId");
    if (!checkoutRequestId) return NextResponse.json({ error: "Missing checkout reference." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { error: replayError } = await db.rpc("replay_mpesa_callback_inbox", {
      p_checkout_request_id: checkoutRequestId,
    });
    if (replayError) {
      console.error("M-Pesa callback inbox replay failed", {
        checkoutRequestId,
        code: replayError.code ?? null,
      });
    }
    const { data, error } = await db.from("payment_transactions")
      .select("status,provider_receipt,paid_at,failure_code")
      .eq("provider", "mpesa").eq("provider_checkout_id", checkoutRequestId)
      .eq("payer_id", profile.id).maybeSingle();
    if (error || !data) return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Your session could not be verified." }, { status: 401 });
  }
}

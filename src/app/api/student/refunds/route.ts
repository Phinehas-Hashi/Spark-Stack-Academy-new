import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const body = await request.json() as { paymentTransactionId?: string; amountKes?: number; reason?: string };
    const paymentTransactionId = String(body.paymentTransactionId || "");
    const amount = Number(body.amountKes);
    const reason = String(body.reason || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(paymentTransactionId) || !Number.isFinite(amount) || amount <= 0 || reason.length < 10 || reason.length > 1000) {
      return NextResponse.json({ error: "Provide a valid payment, refund amount and reason (at least 10 characters)." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    const { data, error } = await db.rpc("request_payment_refund", {
      p_payment_transaction_id: paymentTransactionId,
      p_payer_id: profile.id,
      p_amount_kes: amount,
      p_reason: reason,
    });
    if (error) return NextResponse.json({ error: error.message || "Refund request could not be submitted." }, { status: 409 });
    return NextResponse.json(data, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Your session could not be verified." }, { status: 401 });
  }
}

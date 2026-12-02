import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["founder"]);
    const body = await request.json() as { pricingKey?: string; amountKes?: number; reason?: string };
    const pricingKey = body.pricingKey;
    const amountKes = Number(body.amountKes);
    if ((pricingKey !== "premium_monthly" && pricingKey !== "premium_annual") ||
        !Number.isSafeInteger(amountKes) || amountKes < 1 || amountKes > 10_000_000) {
      return NextResponse.json({ error: "Enter a valid whole-number KSh price for a Premium plan." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    const { data, error } = await db.rpc("set_premium_plan_price", {
      p_pricing_key: pricingKey, p_amount_kes: amountKes,
      p_changed_by: profile.id, p_reason: String(body.reason || "").slice(0, 500),
    });
    if (error) {
      console.error("Premium pricing update failed", error.message);
      return NextResponse.json({ error: "The Premium price could not be saved." }, { status: 500 });
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Founder authorization is required." }, { status: 401 });
  }
}

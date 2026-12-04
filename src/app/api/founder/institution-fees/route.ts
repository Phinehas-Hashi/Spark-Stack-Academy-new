import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("institution_fee_catalog").select("id,fee_key,name,description,fee_type,amount_kes,is_active,is_required,updated_at").order("fee_type").order("name");
    if (error) throw error;
    return NextResponse.json({ fees: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load institution fees";
    return NextResponse.json({ error: message }, { status: message === "FORBIDDEN" ? 403 : 401 });
  }
}
export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["founder"]);
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const feeType = String(body.fee_type ?? "");
    const amount = Number(body.amount_kes);
    const description = String(body.description ?? "").trim();
    const feeKey = String(body.fee_key ?? name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")).trim();
    const validFeeTypes: string[] = ["onboarding","monthly_platform","annual_platform","service"];
    if (feeType === "monthly_platform" || feeType === "annual_platform") { return NextResponse.json({ error: "Monthly and annual institution subscription prices are controlled in the Commercial Pricing Catalogue. Approve the matching institution subscription price there." }, { status: 409 }); }\n    if (!name || name.length > 100 || !feeKey || !/^[a-z0-9_]{2,80}$/.test(feeKey) || !validFeeTypes.includes(feeType) || !Number.isFinite(amount) || amount < 0 || amount > 100000000) {
      return NextResponse.json({ error: "Provide a valid fee name, category and non-negative KES amount." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("institution_fee_catalog").upsert({
      fee_key: feeKey, name, description, fee_type: feeType, amount_kes: amount,
      is_active: body.is_active !== false, is_required: body.is_required === true,
      updated_by: profile.id, created_by: profile.id, updated_at: new Date().toISOString(),
    }, { onConflict: "fee_key" }).select("id,fee_key,name,description,fee_type,amount_kes,is_active,is_required,updated_at").single();
    if (error) throw error;
    await db.from("audit_logs").insert({ actor_profile_id: profile.id, action: "institution_fee_updated", resource_type: "institution_fee_catalog", resource_id: data.id, metadata: { fee_key: feeKey, fee_type: feeType, amount_kes: amount, is_active: data.is_active } });
    return NextResponse.json({ fee: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save institution fee";
    return NextResponse.json({ error: message }, { status: message === "FORBIDDEN" ? 403 : 401 });
  }
}

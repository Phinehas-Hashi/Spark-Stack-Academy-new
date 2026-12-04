import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireInstitutionPermission } from "@/lib/institution/permissions";
export const runtime = "nodejs";

async function institutionContext(institutionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(institutionId)) throw new Error("INSTITUTION_SELECTION_REQUIRED");
  const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
  const db = createSupabaseAdminClient();
  const { data: membership, error } = await db.from("institution_members")
    .select("institution_id,member_role").eq("profile_id", profile.id).eq("institution_id", institutionId)
    .eq("status", "active").maybeSingle();
  if (error || !membership) throw new Error("INSTITUTION_NOT_LINKED");
  return { profile, db, membership };
}

export async function GET(request: Request) {
  try {
    const institutionId = new URL(request.url).searchParams.get("institutionId") || "";
    const { db } = await requireInstitutionPermission(
      (await requireAcademyUser(["institution_owner", "institution_staff"])).profile.id,
      institutionId,
      "finance.read",
    );
    const { data, error } = await db.from("institution_merchant_accounts")
      .select("id,provider,account_type,merchant_name,merchant_number,account_reference,status,verification_note,verified_at,created_at")
      .eq("institution_id", institutionId).order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ accounts: data || [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: message === "INSTITUTION_SELECTION_REQUIRED" ? "Select an institution workspace." : "Institution access could not be verified." }, { status: 403 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { institutionId?: string; accountType?: string; merchantName?: string; merchantNumber?: string; accountReference?: string };
    const { profile, db, membership } = await institutionContext(String(body.institutionId || ""));
    const blocked = await getMaintenanceBlock(profile, "institution_finance", "critical_write");
    if (blocked) return NextResponse.json({ error: blocked.message }, { status: 503 });
    if (membership.member_role !== "owner") return NextResponse.json({ error: "Only the institution owner can register its merchant account." }, { status: 403 });
    const accountType = String(body.accountType || "");
    const merchantName = String(body.merchantName || "").trim();
    const merchantNumber = String(body.merchantNumber || "").replace(/\\s/g, "");
    const accountReference = String(body.accountReference || "").trim();
    if (!["paybill", "till"].includes(accountType) || merchantName.length < 2 || merchantName.length > 120 ||
        !/^[0-9]{5,10}$/.test(merchantNumber) || accountReference.length > 40) {
      return NextResponse.json({ error: "Enter a valid M-Pesa Paybill or Till number and registered merchant name." }, { status: 400 });
    }
    if (accountType === "paybill" && !accountReference) return NextResponse.json({ error: "A Paybill account reference is required." }, { status: 400 });
    const { data, error } = await db.from("institution_merchant_accounts").insert({
      institution_id: membership.institution_id, provider: "mpesa", account_type: accountType,
      merchant_name: merchantName, merchant_number: merchantNumber, account_reference: accountReference || null,
      status: "pending_verification", created_by: profile.id,
    }).select("id,account_type,merchant_name,merchant_number,account_reference,status,created_at").single();
    if (error) throw error;
    await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: "institution_merchant_account_submitted",
      resource_type: "institution_merchant_accounts", resource_id: data.id,
      metadata: { institution_id: membership.institution_id, account_type: accountType, merchant_number: merchantNumber },
    });
    return NextResponse.json({ account: data, message: "Merchant details submitted for Founder verification." }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: message === "INSTITUTION_SELECTION_REQUIRED" ? "Select an institution workspace." : "Merchant account could not be registered." }, { status: 400 });
  }
}

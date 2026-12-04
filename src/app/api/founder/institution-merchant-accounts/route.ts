import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("institution_merchant_accounts")
      .select("id,institution_id,provider,account_type,merchant_name,merchant_number,account_reference,status,verification_note,created_at,verified_at")
      .order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    const ids = [...new Set((data || []).map(x => x.institution_id))];
    const { data: institutions } = ids.length
      ? await db.from("institutions").select("id,name").in("id", ids)
      : { data: [] };
    const names = new Map((institutions || []).map(x => [x.id, x.name]));
    return NextResponse.json({ accounts: (data || []).map(x => ({ ...x, institution_name: names.get(x.institution_id) || "Institution" })) });
  } catch { return NextResponse.json({ error: "Founder authorization required." }, { status: 403 }); }
}

export async function PATCH(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["founder"]);
    const body = await request.json() as { accountId?: string; action?: string; note?: string };
    const accountId = String(body.accountId || "");
    const action = String(body.action || "");
    const note = String(body.note || "").trim().slice(0, 500);
    if (!/^[0-9a-f-]{36}$/i.test(accountId) || !["verify", "reject", "suspend"].includes(action)) {
      return NextResponse.json({ error: "Invalid merchant account review." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    const { data: current, error: lookupError } = await db.from("institution_merchant_accounts")
      .select("id,institution_id,status").eq("id", accountId).maybeSingle();
    if (lookupError || !current) return NextResponse.json({ error: "Merchant account not found." }, { status: 404 });
    const status = action === "verify" ? "verified" : action === "reject" ? "rejected" : "suspended";
    if (action === "verify" && current.status !== "pending_verification") return NextResponse.json({ error: "Only pending merchant accounts can be verified." }, { status: 409 });
    const { data, error } = await db.from("institution_merchant_accounts").update({
      status, verified_by: action === "verify" ? profile.id : null,
      verified_at: action === "verify" ? new Date().toISOString() : null,
      verification_note: note, updated_at: new Date().toISOString(),
    }).eq("id", accountId).select("id,status").single();
    if (error) throw error;
    await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: "institution_merchant_account_" + action,
      resource_type: "institution_merchant_accounts", resource_id: accountId,
      metadata: { institution_id: current.institution_id, previous_status: current.status, status, note },
    });
    return NextResponse.json({ account: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Merchant account review failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

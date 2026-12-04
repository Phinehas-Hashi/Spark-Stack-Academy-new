import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { verifyFirebaseIdToken } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { idToken?: string; token?: string };
  try {
    body = await request.json() as { idToken?: string; token?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body.idToken || !body.token || body.token.length < 32 || body.token.length > 200) {
    return NextResponse.json({ error: "A signed-in Academy account and valid invitation are required." }, { status: 400 });
  }

  try {
    const identity = await verifyFirebaseIdToken(body.idToken);
    const email = identity.email?.trim().toLowerCase();
    if (!identity.uid || !email) {
      return NextResponse.json({ error: "Sign in with the exact email address that received this invitation." }, { status: 403 });
    }

    const db = createSupabaseAdminClient();
    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("id,role,account_status,email")
      .eq("firebase_uid", identity.uid)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.email.trim().toLowerCase() !== email || profile.account_status !== "active") {
      return NextResponse.json({ error: "No active Academy profile matches this verified account." }, { status: 403 });
    }
    if (profile.role === "founder" || profile.role === "admin") {
      return NextResponse.json({ error: "This account already has privileged access." }, { status: 409 });
    }

    const tokenHash = createHash("sha256").update(body.token).digest("hex");
    const now = new Date().toISOString();
    const { data: invitation, error: claimError } = await db
      .from("admin_invitations")
      .update({ accepted_at: now, accepted_profile_id: profile.id })
      .eq("token_hash", tokenHash)
      .eq("email", email)
      .eq("role", "admin")
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", now)
      .select("id,invited_by")
      .maybeSingle();
    if (claimError) throw claimError;
    if (!invitation) {
      return NextResponse.json({ error: "This invitation is invalid, expired, revoked, or already used." }, { status: 410 });
    }

    const { error: updateError } = await db
      .from("profiles")
      .update({ role: "admin", updated_at: now })
      .eq("id", profile.id)
      .eq("role", profile.role)
      .eq("account_status", "active");
    if (updateError) throw updateError;

    const { error: grantAuditError } = await db.from("audit_logs").insert({
      actor_profile_id: invitation.invited_by,
      action: "founder_admin_granted",
      resource_type: "profiles",
      resource_id: profile.id,
      metadata: { email, previous_role: profile.role, invitation_id: invitation.id },
    });
    if (grantAuditError) console.error("Founder admin grant audit failed:", grantAuditError.message);

    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profile.id,
      action: "admin_invitation_accepted",
      resource_type: "profiles",
      resource_id: profile.id,
      metadata: { invitation_id: invitation.id, email },
    });
    if (auditError) console.error("Invitation acceptance audit failed:", auditError.message);

    return NextResponse.json({ ok: true, message: "Administrator access activated. Sign in through private staff access." });
  } catch (error) {
    console.error("Admin invitation acceptance failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "The invitation could not be accepted. Verify your sign-in and try again." }, { status: 401 });
  }
}
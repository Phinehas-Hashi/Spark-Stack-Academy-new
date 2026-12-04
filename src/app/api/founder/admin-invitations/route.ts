import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  let actor: string;
  try {
    const auth = await requireAcademyUser(["founder"]);
    actor = auth.profile.id;
  } catch {
    return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 });
  }

  let email = "";
  try {
    const body = await request.json() as { email?: string };
    email = String(body.email ?? "").trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!emailPattern.test(email) || email.length > 254) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const db = createSupabaseAdminClient();
  try {
    const { data: target, error: lookupError } = await db
      .from("profiles")
      .select("id,role,account_status,email")
      .eq("email", email)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!target) {
      return NextResponse.json({ error: "The invitee must first create an Academy account, then sign in with this email." }, { status: 404 });
    }
    if (target.role === "founder" || target.role === "admin") {
      return NextResponse.json({ error: "This account already has privileged access." }, { status: 409 });
    }
    if (target.account_status !== "active") {
      return NextResponse.json({ error: "Only active Academy accounts can be invited." }, { status: 409 });
    }

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

    const { error: revokeError } = await db
      .from("admin_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("email", email)
      .is("accepted_at", null)
      .is("revoked_at", null);
    if (revokeError) throw revokeError;

    const { data: invitation, error: insertError } = await db
      .from("admin_invitations")
      .insert({ email, role: "admin", token_hash: tokenHash, invited_by: actor, expires_at: expiresAt })
      .select("id")
      .single();
    if (insertError) throw insertError;

    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: actor,
      action: "founder_admin_invitation_created",
      resource_type: "admin_invitations",
      resource_id: invitation.id,
      metadata: { email, role: "admin", expires_at: expiresAt },
    });
    if (auditError) console.error("Admin invitation audit failed:", auditError.message);

    const inviteUrl = new URL("/admin-invite", request.url);
    inviteUrl.searchParams.set("token", token);
    return NextResponse.json({ ok: true, email, expiresAt, inviteUrl: inviteUrl.toString() }, { status: 201 });
  } catch (error) {
    console.error("Admin invitation creation failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "The invitation could not be created." }, { status: 500 });
  }
}
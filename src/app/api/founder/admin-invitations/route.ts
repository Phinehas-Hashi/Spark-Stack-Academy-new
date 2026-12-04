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
export async function GET() {
  try {
    const auth = await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("admin_invitations")
      .select("id,email,role,expires_at,accepted_at,revoked_at,created_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return NextResponse.json({ invitations: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: message === "FORBIDDEN" || message === "UNAUTHENTICATED" ? "Founder authorization is required." : "Invitations could not be loaded." }, { status: message === "FORBIDDEN" || message === "UNAUTHENTICATED" ? 403 : 500 });
  }
}

export async function DELETE(request: Request) {
  let actor: string;
  try {
    const auth = await requireAcademyUser(["founder"]);
    actor = auth.profile.id;
  } catch {
    return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 });
  }
  let id = "";
  try {
    const body = await request.json() as { id?: string };
    id = String(body.id ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Select a valid invitation." }, { status: 400 });
  }
  const db = createSupabaseAdminClient();
  const now = new Date().toISOString();
  const { data, error } = await db.from("admin_invitations")
    .update({ revoked_at: now }).eq("id", id)
    .is("accepted_at", null).is("revoked_at", null)
    .select("id,email").maybeSingle();
  if (error) {
    console.error("Admin invitation revocation failed:", error.message);
    return NextResponse.json({ error: "The invitation could not be revoked." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "This invitation is already accepted, revoked or unavailable." }, { status: 409 });
  const { error: auditError } = await db.from("audit_logs").insert({
    actor_profile_id: actor,
    action: "founder_admin_invitation_revoked",
    resource_type: "admin_invitations",
    resource_id: data.id,
    metadata: { email: data.email },
  });
  if (auditError) console.error("Admin invitation revocation audit failed:", auditError.message);
  return NextResponse.json({ ok: true, message: "Invitation revoked." });
}

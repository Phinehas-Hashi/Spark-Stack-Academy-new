import { NextResponse } from "next/server";
import { verifyFirebaseIdToken } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { idToken?: string };
    if (!body.idToken) return NextResponse.json({ error: "A verified Firebase identity is required." }, { status: 400 });

    const identity = await verifyFirebaseIdToken(body.idToken);
    const email = identity.email?.trim().toLowerCase();
    if (!identity.uid || !email || identity.email_verified !== true) {
      return NextResponse.json({ error: "Sign in with a Firebase account that has a verified email address." }, { status: 403 });
    }

    const configuredEmail = process.env.FOUNDER_BOOTSTRAP_EMAIL?.trim().toLowerCase();
    if (!configuredEmail || email !== configuredEmail) {
      return NextResponse.json({ error: "Founder account provisioning is not enabled for this email." }, { status: 403 });
    }

    const db = createSupabaseAdminClient();
    const { data: existing, error: lookupError } = await db
      .from("profiles")
      .select("id,role,account_status,full_name,email")
      .eq("firebase_uid", identity.uid)
      .maybeSingle();
    if (lookupError) throw lookupError;

    if (existing?.role === "founder" && existing.account_status === "active") {
      return NextResponse.json({ ok: true, alreadyProvisioned: true });
    }
    if (existing && (existing.account_status !== "active" || !["student", "instructor"].includes(existing.role))) {
      return NextResponse.json({ error: "This Academy profile cannot be promoted through first-time Founder provisioning." }, { status: 403 });
    }

    const { data: founder, error: founderError } = await db.from("profiles").select("id").eq("role", "founder").maybeSingle();
    if (founderError) throw founderError;
    if (founder) return NextResponse.json({ error: "A Founder account has already been provisioned. Contact the existing Founder." }, { status: 409 });

    let profileId = existing?.id;
    if (existing) {
      const { data: promoted, error } = await db.from("profiles")
        .update({ role: "founder", full_name: existing.full_name || String((identity as { name?: string }).name ?? "Spark Stack Founder").slice(0, 100), updated_at: new Date().toISOString() })
        .eq("id", existing.id)
        .eq("role", existing.role)
        .eq("account_status", "active")
        .select("id")
        .maybeSingle();
      if (error) {
        if (error.code === "23505") return NextResponse.json({ error: "Founder account provisioning has already been completed." }, { status: 409 });
        throw error;
      }
      if (!promoted) return NextResponse.json({ error: "The Academy profile changed during provisioning. Sign in again and retry." }, { status: 409 });
      profileId = promoted.id;
    } else {
      const { data: created, error } = await db.from("profiles").insert({
        firebase_uid: identity.uid,
        email,
        full_name: String((identity as { name?: string }).name ?? "Spark Stack Founder").slice(0, 100),
        role: "founder",
        account_status: "active",
      }).select("id").single();
      if (error) {
        if (error.code === "23505") return NextResponse.json({ error: "Founder account provisioning has already been completed." }, { status: 409 });
        throw error;
      }
      profileId = created.id;
    }

    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profileId,
      action: "founder_account_bootstrapped",
      resource_type: "profiles",
      resource_id: profileId,
      metadata: { email, promoted_existing_profile: Boolean(existing) },
    });
    if (auditError) console.error("Founder bootstrap audit failed:", auditError.message);

    return NextResponse.json({ ok: true, created: !existing, promoted: Boolean(existing) }, { status: existing ? 200 : 201 });
  } catch (error) {
    console.error("Founder bootstrap failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Founder identity could not be verified. Check the account and server configuration." }, { status: 503 });
  }
}
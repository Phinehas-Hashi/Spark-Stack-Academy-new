import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
    const maintenance = await getMaintenanceBlock(profile, "institution_management", "critical_write");
    if (maintenance) return NextResponse.json({ error: maintenance.message, maintenance }, { status: 503 });

    const body = await request.json() as { institutionId?: string; email?: string; member_role?: string };
    const institutionId = String(body.institutionId || "");
    const email = String(body.email ?? "").trim().toLowerCase();
    const role = String(body.member_role ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(institutionId) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !new Set(["admin", "moderator", "instructor", "staff", "student"]).has(role)) {
      return NextResponse.json({ error: "Select an institution, enter a valid account email and choose an institution role." }, { status: 400 });
    }

    const db = createSupabaseAdminClient();
    const { data: membership, error: membershipError } = await db.from("institution_members")
      .select("institution_id,member_role")
      .eq("profile_id", profile.id).eq("institution_id", institutionId).eq("status", "active").maybeSingle();
    if (membershipError) throw membershipError;
    if (!membership || !["owner", "admin"].includes(membership.member_role)) {
      return NextResponse.json({ error: "You do not have member-management access to this institution." }, { status: 403 });
    }
    if (role === "admin" && membership.member_role !== "owner") {
      return NextResponse.json({ error: "Only the institution owner can assign administrator access." }, { status: 403 });
    }

    const { data: target, error: lookupError } = await db.from("profiles")
      .select("id,email,role,account_status,full_name").eq("email", email).maybeSingle();
    if (lookupError) throw lookupError;
    if (!target) return NextResponse.json({ error: "No Academy account exists for this email. The person must register first." }, { status: 404 });
    if (target.account_status !== "active") return NextResponse.json({ error: "This Academy account is not active." }, { status: 409 });

    const academyRoleMatches =
      (role === "instructor" && target.role === "instructor") ||
      (role === "student" && target.role === "student") ||
      (["admin", "moderator", "staff"].includes(role) && ["institution_owner", "institution_staff"].includes(target.role));
    if (!academyRoleMatches) {
      return NextResponse.json({ error: "The selected institution role does not match this account's Academy role." }, { status: 409 });
    }

    const { data: existing, error: existingError } = await db.from("institution_members")
      .select("status").eq("institution_id", institutionId).eq("profile_id", target.id).maybeSingle();
    if (existingError) throw existingError;
    if (existing?.status === "active") {
      return NextResponse.json({ error: "This account is already an active member of your institution." }, { status: 409 });
    }

    const { error: upsertError } = await db.from("institution_members").upsert({
      institution_id: institutionId, profile_id: target.id, member_role: role, status: "active",
    }, { onConflict: "institution_id,profile_id" });
    if (upsertError) throw upsertError;

    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: "institution_member_added",
      resource_type: "institution_members", resource_id: target.id,
      metadata: { institution_id: institutionId, member_role: role, email: target.email },
    });
    if (auditError) throw auditError;

    return NextResponse.json({ success: true, member: { name: target.full_name, email: target.email, role } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to add institution member";
    return NextResponse.json({ error: message }, { status: message === "FORBIDDEN" ? 403 : 401 });
  }
}

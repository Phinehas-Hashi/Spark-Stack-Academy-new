import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { requireInstitutionPermission } from "@/lib/institution/permissions";

export const runtime = "nodejs";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type ImportRow = { email?: string };
type Result = { email: string; status: "linked" | "already_member" | "membership_exists" | "not_found" | "not_student" | "inactive" | "error"; message: string };

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
    const maintenance = await getMaintenanceBlock(profile, "institution_management", "critical_write");
    if (maintenance) return NextResponse.json({ error: maintenance.message, maintenance }, { status: 503 });

    const body = await request.json() as { institutionId?: string; rows?: ImportRow[] };
    const institutionId = String(body.institutionId ?? "");
    if (!Array.isArray(body.rows) || body.rows.length < 1 || body.rows.length > 200) {
      return NextResponse.json({ error: "Submit between 1 and 200 student rows per batch." }, { status: 400 });
    }

    const { db } = await requireInstitutionPermission(profile.id, institutionId, "students.link");
    const normalized = body.rows.map(row => String(row?.email ?? "").trim().toLowerCase());
    const results: Result[] = [];
    const firstOccurrence = new Map<string, number>();
    normalized.forEach((email, index) => {
      if (!EMAIL_PATTERN.test(email) || email.length > 254) {
        results.push({ email, status: "error", message: "Invalid email" });
        return;
      }
      if (firstOccurrence.has(email)) {
        results.push({ email, status: "error", message: "Duplicate in this batch" });
        return;
      }
      firstOccurrence.set(email, index);
    });
    const uniqueEmails = [...firstOccurrence.keys()];
    if (!uniqueEmails.length) return NextResponse.json({ results });

    const { data: accounts, error: accountError } = await db.from("profiles")
      .select("id,email,role,account_status,full_name")
      .in("email", uniqueEmails);
    if (accountError) throw accountError;
    const accountByEmail = new Map((accounts ?? []).map(account => [String(account.email).toLowerCase(), account]));
    const accountIds = (accounts ?? []).map(account => account.id);
    const { data: existingRows, error: existingError } = accountIds.length
      ? await db.from("institution_members").select("profile_id,status").eq("institution_id", institutionId).in("profile_id", accountIds)
      : { data: [], error: null };
    if (existingError) throw existingError;
    const existingByProfile = new Map((existingRows ?? []).map(member => [member.profile_id, member.status]));

    const toLink: { institution_id: string; profile_id: string; member_role: "student"; status: "active" }[] = [];
    for (const email of uniqueEmails) {
      const account = accountByEmail.get(email);
      if (!account) {
        results.push({ email, status: "not_found", message: "Academy account not found" });
      } else if (account.account_status !== "active") {
        results.push({ email, status: "inactive", message: "Academy account is inactive" });
      } else if (account.role !== "student") {
        results.push({ email, status: "not_student", message: "Account is not a student" });
      } else if (existingByProfile.has(account.id)) {
        const membershipStatus = existingByProfile.get(account.id);
        results.push({ email, status: membershipStatus === "active" ? "already_member" : "membership_exists", message: membershipStatus === "active" ? "Already linked" : `Existing membership is ${membershipStatus}; owner review required` });
      } else {
        toLink.push({ institution_id: institutionId, profile_id: account.id, member_role: "student", status: "active" });
      }
    }

    if (toLink.length) {
      const { error: upsertError } = await db.from("institution_members")
        .upsert(toLink, { onConflict: "institution_id,profile_id" });
      if (upsertError) throw upsertError;
      const auditRows = toLink.map(member => ({
        actor_profile_id: profile.id,
        action: "institution_bulk_students_linked",
        resource_type: "institution_members",
        resource_id: member.profile_id,
        metadata: { institution_id: institutionId, member_role: "student", import_method: "csv" },
      }));
      const { error: auditError } = await db.from("audit_logs").insert(auditRows);
      if (auditError) throw auditError;
      for (const member of toLink) {
        const account = accounts?.find(item => item.id === member.profile_id);
        results.push({ email: String(account?.email ?? ""), status: "linked", message: "Linked successfully" });
      }
    }

    const order = new Map(normalized.map((email, index) => [email, index]));
    results.sort((a, b) => (order.get(a.email) ?? 0) - (order.get(b.email) ?? 0));
    return NextResponse.json({
      success: true,
      results,
      summary: {
        linked: results.filter(item => item.status === "linked").length,
        alreadyMember: results.filter(item => item.status === "already_member").length,
        needsAttention: results.filter(item => !["linked", "already_member"].includes(item.status)).length,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "INSTITUTION_SELECTION_REQUIRED" ? 400
      : ["INSTITUTION_ACCESS_DENIED", "INSTITUTION_PERMISSION_DENIED", "FORBIDDEN"].includes(message) ? 403 : 500;
    return NextResponse.json({
      error: status === 403 ? "You do not have permission to import students into this institution."
        : status === 400 ? "Select a valid institution workspace."
        : status === 401 ? "Sign in to import students."
        : "The student import could not be completed.",
    }, { status });
  }
}

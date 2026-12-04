import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type InstitutionRole =
  | "owner" | "admin" | "department_manager" | "finance_manager"
  | "moderator" | "instructor" | "staff" | "student";
export type InstitutionPermission =
  | "members.read" | "members.invite" | "members.invite_admin" | "members.revoke"
  | "students.read" | "students.link" | "enrolments.read" | "enrolments.manage"
  | "departments.read" | "departments.manage"
  | "courses.read" | "courses.manage" | "assessments.manage"
  | "finance.read" | "finance.manage" | "reports.read"
  | "communications.manage" | "settings.manage" | "security.read";

const grants: Record<InstitutionRole, readonly InstitutionPermission[]> = {
  owner: [
    "members.read","members.invite","members.invite_admin","members.revoke",
    "students.read","students.link","enrolments.read","enrolments.manage",
    "departments.read","departments.manage","courses.read","courses.manage",
    "assessments.manage","finance.read","finance.manage","reports.read",
    "communications.manage","settings.manage","security.read",
  ],
  admin: [
    "members.read","members.invite","members.revoke","students.read","students.link",
    "enrolments.read","enrolments.manage","departments.read","departments.manage",
    "courses.read","courses.manage","assessments.manage","finance.read","reports.read",
    "communications.manage","security.read",
  ],
  department_manager: [
    "members.read","students.read","enrolments.read","enrolments.manage",
    "departments.read","departments.manage","courses.read","courses.manage",
    "assessments.manage","reports.read",
  ],
  finance_manager: ["finance.read","finance.manage","reports.read"],
  moderator: ["members.read","communications.manage","reports.read"],
  instructor: ["members.read","students.read","courses.read","courses.manage","assessments.manage","reports.read"],
  staff: ["members.read","students.read","students.link","enrolments.read","enrolments.manage","communications.manage","reports.read"],
  student: [],
};

export function hasInstitutionPermission(role: string, permission: InstitutionPermission): boolean {
  return (grants[role as InstitutionRole] ?? []).includes(permission);
}

export async function getInstitutionAccess(profileId: string, institutionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(institutionId)) throw new Error("INSTITUTION_SELECTION_REQUIRED");
  const db = createSupabaseAdminClient();
  const { data: membership, error } = await db.from("institution_members")
    .select("institution_id,member_role,status,department_id")
    .eq("profile_id", profileId).eq("institution_id", institutionId).eq("status", "active").maybeSingle();
  if (error) throw error;
  if (!membership) throw new Error("INSTITUTION_ACCESS_DENIED");
  return { db, membership: membership as { institution_id: string; member_role: InstitutionRole; status: string; department_id: string | null } };
}

export async function requireInstitutionPermission(
  profileId: string, institutionId: string, permission: InstitutionPermission,
) {
  const access = await getInstitutionAccess(profileId, institutionId);
  if (!hasInstitutionPermission(access.membership.member_role, permission)) {
    throw new Error("INSTITUTION_PERMISSION_DENIED");
  }
  return access;
}

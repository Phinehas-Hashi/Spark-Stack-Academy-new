import { NextResponse } from "next/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

function currentStatus(record: { status: string; expires_at?: string | null }) {
  if (record.status === "verified" && record.expires_at && Date.parse(record.expires_at) <= Date.now()) return "expired";
  return record.status;
}

export async function GET() {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  let profile;
  try { ({ profile } = await requireAcademyUser()); }
  catch { return NextResponse.json({ error: "Sign in to view verification status." }, { status: 401 }); }

  const db = createSupabaseAdminClient();
  let profileVerification = null;
  if (["founder","admin","instructor","student"].includes(profile.role)) {
    const { data, error } = await db.from("verification_records")
      .select("subject_role,status,level,internally_assigned,issued_at,expires_at")
      .eq("subject_profile_id", profile.id).maybeSingle();
    if (error) return NextResponse.json({ error: "Verification status could not be loaded." }, { status: 500 });
    profileVerification = data ? { ...data, status: currentStatus(data) } : null;
  }

  let institutionVerifications: Array<Record<string, unknown>> = [];
  if (["institution_owner","institution_staff"].includes(profile.role)) {
    const { data: memberships, error: membershipError } = await db.from("institution_members")
      .select("institution_id,member_role,status").eq("profile_id", profile.id).eq("status", "active");
    if (membershipError) return NextResponse.json({ error: "Institution verification status could not be loaded." }, { status: 500 });
    const ownedInstitutions = profile.role === "institution_owner"
      ? await db.from("institutions").select("id").eq("created_by", profile.id)
      : { data: [], error: null };
    if (ownedInstitutions.error) return NextResponse.json({ error: "Institution verification status could not be loaded." }, { status: 500 });
    const ids = [...new Set([
      ...(memberships ?? []).map((item) => item.institution_id),
      ...(ownedInstitutions.data ?? []).map((item) => item.id),
    ])];
    if (ids.length) {
      const { data, error } = await db.from("verification_records")
        .select("subject_institution_id,subject_role,status,level,issued_at,expires_at")
        .in("subject_institution_id", ids);
      if (error) return NextResponse.json({ error: "Institution verification status could not be loaded." }, { status: 500 });
      institutionVerifications = (data ?? []).map((record) => ({
        ...record,
        status: currentStatus(record),
        membershipRole: memberships?.find((item) => item.institution_id === record.subject_institution_id)?.member_role ?? null,
      }));
    }
  }

  return NextResponse.json({
    profileVerification,
    institutionVerifications,
    note: "Verification is informational and does not change Academy account permissions.",
  });
}

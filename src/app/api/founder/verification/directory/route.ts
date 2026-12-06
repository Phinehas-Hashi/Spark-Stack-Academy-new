import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  try { await requireAcademyUser(["founder"]); }
  catch { return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 }); }
  const term = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (term.length < 3 || term.length > 100) return NextResponse.json({ results: [] });
  const db = createSupabaseAdminClient();
  const safe = term.replace(/[,%()]/g, " ").trim();
  const [profiles, institutions] = await Promise.all([
    db.from("profiles").select("id,full_name,email,role,account_status")
      .in("role", ["instructor", "student"]).eq("account_status", "active")
      .or("full_name.ilike.%"+safe+"%,email.ilike.%"+safe+"%").limit(20),
    db.from("institutions").select("id,name,legal_name,registration_number")
      .ilike("name", "%"+safe+"%").limit(10),
  ]);
  if (profiles.error || institutions.error) return NextResponse.json({ error: "The verification directory could not be searched." }, { status: 500 });
  const profileIds = (profiles.data ?? []).map(p => p.id);
  const institutionIds = (institutions.data ?? []).map(i => i.id);
  const [profileRecords, institutionRecords] = await Promise.all([
    profileIds.length ? db.from("verification_records").select("subject_profile_id,status,expires_at,internally_assigned").in("subject_profile_id", profileIds) : Promise.resolve({ data: [], error: null }),
    institutionIds.length ? db.from("verification_records").select("subject_institution_id,status,expires_at,internally_assigned").in("subject_institution_id", institutionIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (profileRecords.error || institutionRecords.error) return NextResponse.json({ error: "Verification status could not be checked." }, { status: 500 });
  return NextResponse.json({
    results: [
      ...(profiles.data ?? []).map(profile => ({
        subjectType: "profile", id: profile.id, label: profile.full_name || profile.email,
        detail: profile.email, role: profile.role,
        verification: (() => { const record = profileRecords.data?.find(r => r.subject_profile_id === profile.id) ?? null; return record ? { ...record, status: record.status === "verified" && record.expires_at && Date.parse(record.expires_at) <= Date.now() ? "expired" : record.status } : null; })(),
      })),
      ...(institutions.data ?? []).map(institution => ({
        subjectType: "institution", id: institution.id, label: institution.name,
        detail: institution.legal_name || institution.registration_number || "Institution",
        role: "institution",
        verification: (() => { const record = institutionRecords.data?.find(r => r.subject_institution_id === institution.id) ?? null; return record ? { ...record, status: record.status === "verified" && record.expires_at && Date.parse(record.expires_at) <= Date.now() ? "expired" : record.status } : null; })(),
      })),
    ],
  });
}

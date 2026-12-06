import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIONS = ["grant", "renew", "suspend", "reinstate", "revoke"] as const;

async function founder() {
  return requireAcademyUser(["founder"]);
}

export async function GET() {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  let actor;
  try { actor = await founder(); } catch { return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 }); }
  const db = createSupabaseAdminClient();
  const { data: records, error } = await db.from("verification_records")
    .select("id,subject_type,subject_profile_id,subject_institution_id,subject_role,status,level,internally_assigned,issued_at,expires_at,suspended_at,revoked_at,founder_granted_by,founder_grant_reason,source_application_id")
    .order("updated_at", { ascending: false }).limit(250);
  if (error) return NextResponse.json({ error: "Verification records could not be loaded." }, { status: 500 });
  const profileIds = [...new Set((records ?? []).flatMap(r => [r.subject_profile_id, r.founder_granted_by].filter((x): x is string => !!x)))];
  const institutionIds = [...new Set((records ?? []).flatMap(r => r.subject_institution_id ? [r.subject_institution_id] : []))];
  const [profiles, institutions] = await Promise.all([
    profileIds.length ? db.from("profiles").select("id,full_name,email,role,account_status").in("id", profileIds) : Promise.resolve({ data: [], error: null }),
    institutionIds.length ? db.from("institutions").select("id,name,legal_name,registration_number").in("id", institutionIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (profiles.error || institutions.error) return NextResponse.json({ error: "Verification identities could not be loaded." }, { status: 500 });
  return NextResponse.json({
    records: (records ?? []).map(record => ({
      ...record,
      status: record.status === "verified" && record.expires_at && Date.parse(record.expires_at) <= Date.now() ? "expired" : record.status,
      profile: profiles.data?.find(p => p.id === record.subject_profile_id) ?? null,
      grantedBy: profiles.data?.find(p => p.id === record.founder_granted_by) ?? null,
      institution: institutions.data?.find(i => i.id === record.subject_institution_id) ?? null,
    })),
    actorProfileId: actor.profile.id,
  });
}

export async function POST(request: Request) {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  let actor;
  try { actor = await founder(); } catch { return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 }); }
  let body: {
    action?: string; subjectType?: string; profileId?: string; institutionId?: string;
    reason?: string; validityMonths?: number;
  };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid verification management request." }, { status: 400 }); }
  const action = String(body.action ?? "");
  const subjectType = String(body.subjectType ?? "");
  const profileId = body.profileId == null ? null : String(body.profileId);
  const institutionId = body.institutionId == null ? null : String(body.institutionId);
  const reason = String(body.reason ?? "").trim();
  const validityMonths = Number(body.validityMonths ?? 12);
  if (!(ACTIONS as readonly string[]).includes(action) || !["profile", "institution"].includes(subjectType)
    || (subjectType === "profile" && (!profileId || !UUID.test(profileId) || institutionId))
    || (subjectType === "institution" && (!institutionId || !UUID.test(institutionId) || profileId))
    || reason.length < 10 || reason.length > 1000 || !Number.isInteger(validityMonths) || validityMonths < 1 || validityMonths > 24) {
    return NextResponse.json({ error: "Check the subject, action, reason and validity period." }, { status: 400 });
  }
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("manage_spark_verification_record", {
    p_actor_profile_id: actor.profile.id,
    p_action: action,
    p_subject_type: subjectType,
    p_subject_profile_id: profileId,
    p_subject_institution_id: institutionId,
    p_reason: reason,
    p_validity_months: validityMonths,
  });
  if (error) return NextResponse.json({ error: "The verification action could not be saved." }, { status: 500 });
  const result = data as { status?: string } | null;
  const issues: Record<string, { message: string; code: number }> = {
    forbidden: { message: "Founder authorization is required.", code: 403 },
    invalid_input: { message: "The verification action details are invalid.", code: 400 },
    invalid_subject: { message: "Select exactly one valid profile or institution.", code: 400 },
    subject_not_found: { message: "The selected identity could not be found or is inactive.", code: 404 },
    protected_identity: { message: "Founder and Administrator verification is protected from manual changes.", code: 409 },
    restricted_record: { message: "A suspended or revoked record cannot be overwritten with a new reward.", code: 409 },
    record_not_found: { message: "No verification record exists for this identity.", code: 404 },
    invalid_transition: { message: "This action is not valid for the current verification status.", code: 409 },
  };
  if (result?.status && issues[result.status]) {
    const issue = issues[result.status];
    return NextResponse.json({ error: issue.message }, { status: issue.code });
  }
  if (result?.status !== "success") return NextResponse.json({ error: "The verification action was not confirmed." }, { status: 500 });
  return NextResponse.json({ ok: true, status: result.status, action });
}

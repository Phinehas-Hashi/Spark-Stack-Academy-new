import { NextResponse } from "next/server";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  let actor;
  try { actor = await requireAcademyUser(["founder"]); }
  catch { return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 }); }

  const requestedStatus = new URL(request.url).searchParams.get("status") ?? "pending";
  const allowed = ["pending","needs_information","approved","rejected","all"];
  if (!allowed.includes(requestedStatus)) return NextResponse.json({ error: "Select a valid application status." }, { status: 400 });

  const db = createSupabaseAdminClient();
  let query = db.from("verification_applications")
    .select("id,applicant_profile_id,subject_type,subject_profile_id,subject_institution_id,subject_role,status,applicant_statement,submitted_at,decided_at,updated_at")
    .order("submitted_at", { ascending: false }).limit(100);
  if (requestedStatus === "all") query = query.neq("status", "draft");
  else query = query.eq("status", requestedStatus);
  const { data: applications, error } = await query;
  if (error) return NextResponse.json({ error: "Verification applications could not be loaded." }, { status: 500 });

  const profileIds = [...new Set((applications ?? []).map((item) => item.applicant_profile_id))];
  const institutionIds = [...new Set((applications ?? []).flatMap((item) => item.subject_institution_id ? [item.subject_institution_id] : []))];
  const applicationIds = (applications ?? []).map((item) => item.id);
  const [profiles, institutions, evidence] = await Promise.all([
    profileIds.length ? db.from("profiles").select("id,full_name,email,role,account_status").in("id", profileIds) : Promise.resolve({ data: [], error: null }),
    institutionIds.length ? db.from("institutions").select("id,name,legal_name,registration_number,application_status").in("id", institutionIds) : Promise.resolve({ data: [], error: null }),
    applicationIds.length ? db.from("verification_evidence").select("id,application_id,document_type,original_filename,mime_type,size_bytes,upload_status,review_status,uploaded_at,created_at").in("application_id", applicationIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (profiles.error || institutions.error || evidence.error) return NextResponse.json({ error: "Verification application details could not be loaded." }, { status: 500 });

  return NextResponse.json({
    applications: (applications ?? []).map((application) => ({
      ...application,
      applicant: (profiles.data ?? []).find((item) => item.id === application.applicant_profile_id) ?? null,
      institution: application.subject_institution_id
        ? (institutions.data ?? []).find((item) => item.id === application.subject_institution_id) ?? null
        : null,
      evidence: (evidence.data ?? []).filter((item) => item.application_id === application.id),
    })),
    requestedStatus,
    reviewerProfileId: actor.profile.id,
  });
}

export async function POST(request: Request) {
  if (!isSparkVerifiedEnabled()) return NextResponse.json({ error: "Spark Verified is not enabled." }, { status: 404 });
  let actor;
  try { actor = await requireAcademyUser(["founder"]); }
  catch { return NextResponse.json({ error: "Founder authorization is required." }, { status: 403 }); }

  let body: { applicationId?: string; decision?: string; reason?: string };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid review request." }, { status: 400 }); }

  const applicationId = String(body.applicationId ?? "");
  const decision = String(body.decision ?? "");
  const reason = String(body.reason ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(applicationId)) {
    return NextResponse.json({ error: "Select a valid verification application." }, { status: 400 });
  }
  if (!["approved","rejected","more_information_required"].includes(decision)) {
    return NextResponse.json({ error: "Select a valid review decision." }, { status: 400 });
  }
  if (decision !== "approved" && (reason.length < 10 || reason.length > 1000)) {
    return NextResponse.json({ error: "Provide a decision reason between 10 and 1,000 characters." }, { status: 400 });
  }

  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("review_spark_verification_application", {
    p_application_id: applicationId,
    p_actor_profile_id: actor.profile.id,
    p_decision: decision,
    p_reason: reason,
  });
  if (error) return NextResponse.json({ error: "The verification decision could not be saved." }, { status: 500 });

  const result = data as { status?: string } | null;
  const errorStatuses: Record<string, { message: string; status: number }> = {
    forbidden: { message: "Founder authorization is required.", status: 403 },
    not_found: { message: "The application no longer exists.", status: 404 },
    not_reviewable: { message: "This application has already been reviewed.", status: 409 },
    evidence_incomplete: { message: "The application contains evidence that has not passed upload validation.", status: 409 },
    applicant_inactive: { message: "The applicant account is no longer active.", status: 409 },
    subject_role_changed: { message: "The applicant's Academy role changed after submission.", status: 409 },
    applicant_not_owner: { message: "The applicant is no longer an authorised institution owner.", status: 409 },
    verification_restricted: { message: "This verification record is suspended or revoked and cannot be reactivated through a new application.", status: 409 },
    invalid_input: { message: "The review details are invalid.", status: 400 },
  };
  if (result?.status && errorStatuses[result.status]) {
    const issue = errorStatuses[result.status];
    return NextResponse.json({ error: issue.message }, { status: issue.status });
  }
  if (!result?.status) return NextResponse.json({ error: "The verification decision was not confirmed." }, { status: 500 });
  return NextResponse.json({ ok: true, applicationId, status: result.status });
}

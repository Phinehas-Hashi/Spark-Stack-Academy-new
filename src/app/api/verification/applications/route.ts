import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { createVerificationUploadLinks, type EvidenceUploadRequest } from "@/lib/verification/evidence";

export const runtime = "nodejs";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DOCUMENTS_BY_ROLE: Record<string, string[]> = {
  institution: ["institution_registration","authorisation_document","supporting_document"],
  instructor: ["identity_document","teaching_credential","supporting_document"],
  student: ["identity_document","enrolment_evidence","supporting_document"],
};

function parseEvidence(value: unknown): EvidenceUploadRequest[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3) throw new Error("Provide between one and three evidence documents.");
  return value.map((item) => {
    if (!item || typeof item !== "object") throw new Error("An evidence entry is invalid.");
    const record = item as Record<string, unknown>;
    return {
      documentType: String(record.documentType ?? ""),
      fileName: String(record.fileName ?? ""),
      mimeType: String(record.mimeType ?? ""),
      sizeBytes: Number(record.sizeBytes),
    };
  });
}

async function resolveSubject(profile: { id: string; role: string }, role: string, institutionId: string, db: ReturnType<typeof createSupabaseAdminClient>) {
  if (!Object.hasOwn(DOCUMENTS_BY_ROLE, role)) throw new Error("Select Institution, Instructor or Student verification.");
  if (role === "institution") {
    if (profile.role !== "institution_owner" || !UUID_PATTERN.test(institutionId)) throw new Error("Only an institution owner can apply for institution verification.");
    const { data: institution, error } = await db.from("institutions").select("id,created_by").eq("id", institutionId).maybeSingle();
    if (error || !institution) throw new Error("The selected institution could not be found.");
    let isOwner = institution.created_by === profile.id;
    if (!isOwner) {
      const { data: membership, error: membershipError } = await db.from("institution_members")
        .select("member_role,status").eq("institution_id", institutionId).eq("profile_id", profile.id).maybeSingle();
      if (membershipError) throw new Error("Institution ownership could not be confirmed.");
      isOwner = membership?.member_role === "owner" && membership.status === "active";
    }
    if (!isOwner) throw new Error("Only an active institution owner can apply for this institution.");
    return { subjectType: "institution" as const, subjectProfileId: null, subjectInstitutionId: institutionId };
  }
  if (profile.role !== role) throw new Error("Your Academy account role does not match this verification category.");
  return { subjectType: "profile" as const, subjectProfileId: profile.id, subjectInstitutionId: null };
}

export async function GET() {
  let profile;
  try { ({ profile } = await requireAcademyUser()); }
  catch { return NextResponse.json({ error: "Sign in to view your verification applications." }, { status: 401 }); }

  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("verification_applications")
    .select("id,subject_type,subject_role,status,applicant_statement,submitted_at,decided_at,updated_at")
    .eq("applicant_profile_id", profile.id).order("updated_at", { ascending: false }).limit(20);
  if (error) return NextResponse.json({ error: "Verification applications could not be loaded." }, { status: 500 });

  const ids = (data ?? []).map((item) => item.id);
  const evidenceResult = ids.length
    ? await db.from("verification_evidence").select("id,application_id,document_type,original_filename,mime_type,size_bytes,upload_status,review_status,uploaded_at,created_at").in("application_id", ids)
    : { data: [], error: null };
  if (evidenceResult.error) return NextResponse.json({ error: "Evidence details could not be loaded." }, { status: 500 });

  return NextResponse.json({
    applications: (data ?? []).map((application) => ({
      ...application,
      evidence: (evidenceResult.data ?? []).filter((item) => item.application_id === application.id),
    })),
  });
}

export async function POST(request: Request) {
  let profile;
  try { ({ profile } = await requireAcademyUser()); }
  catch { return NextResponse.json({ error: "Sign in to submit a verification application." }, { status: 401 }); }

  let body: { role?: string; institutionId?: string; statement?: string; evidence?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid application request." }, { status: 400 }); }

  const role = String(body.role ?? "");
  const statement = String(body.statement ?? "").trim();
  if (statement.length > 2000) return NextResponse.json({ error: "The application statement is too long." }, { status: 400 });

  let evidence: EvidenceUploadRequest[];
  try {
    evidence = parseEvidence(body.evidence);
    if (evidence.some((item) => !DOCUMENTS_BY_ROLE[role]?.includes(item.documentType))) throw new Error("Choose evidence types that match the selected verification role.");
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Evidence details are invalid." }, { status: 400 });
  }

  const db = createSupabaseAdminClient();
  let subject;
  try { subject = await resolveSubject(profile, role, String(body.institutionId ?? ""), db); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "The verification subject is invalid." }, { status: 403 }); }

  const lookup = await db.from("verification_records").select("status,expires_at,internally_assigned")
    .match(subject.subjectType === "profile"
      ? { subject_profile_id: subject.subjectProfileId }
      : { subject_institution_id: subject.subjectInstitutionId }).maybeSingle();
  if (lookup.error) return NextResponse.json({ error: "Current verification status could not be checked." }, { status: 500 });
  if (lookup.data?.status === "verified" && (lookup.data.internally_assigned || (lookup.data.expires_at && Date.parse(lookup.data.expires_at) > Date.now()))) {
    return NextResponse.json({ error: "This account or institution already has active verification." }, { status: 409 });
  }

  const applicationId = randomUUID();
  const { error: insertError } = await db.from("verification_applications").insert({
    id: applicationId, applicant_profile_id: profile.id, subject_type: subject.subjectType,
    subject_profile_id: subject.subjectProfileId, subject_institution_id: subject.subjectInstitutionId,
    subject_role: role, status: "draft", applicant_statement: statement,
  });
  if (insertError) {
    return NextResponse.json({ error: insertError.code === "23505"
      ? "An application for this account or institution is already in progress."
      : "The verification application could not be created." }, { status: insertError.code === "23505" ? 409 : 500 });
  }

  try {
    const uploads = await createVerificationUploadLinks(db, applicationId, evidence);
    return NextResponse.json({ ok: true, applicationId, status: "draft", uploads }, { status: 201 });
  } catch (error) {
    await db.from("verification_applications").delete().eq("id", applicationId);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Secure evidence uploads could not be prepared." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  let profile;
  try { ({ profile } = await requireAcademyUser()); }
  catch { return NextResponse.json({ error: "Sign in to update your verification application." }, { status: 401 }); }

  let body: { applicationId?: string; statement?: string; evidence?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid application update." }, { status: 400 }); }

  const applicationId = String(body.applicationId ?? "");
  const statement = String(body.statement ?? "").trim();
  if (!UUID_PATTERN.test(applicationId) || statement.length > 2000) return NextResponse.json({ error: "The application update is invalid." }, { status: 400 });

  let evidence: EvidenceUploadRequest[];
  try { evidence = parseEvidence(body.evidence); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Evidence details are invalid." }, { status: 400 }); }

  const db = createSupabaseAdminClient();
  const { data: application, error } = await db.from("verification_applications")
    .select("id,subject_role,status").eq("id", applicationId).eq("applicant_profile_id", profile.id).maybeSingle();
  if (error) return NextResponse.json({ error: "The application could not be loaded." }, { status: 500 });
  if (!application || !["draft","needs_information"].includes(application.status)) {
    return NextResponse.json({ error: "Only draft applications or applications requesting more information can be updated." }, { status: 409 });
  }
  if (evidence.some((item) => !DOCUMENTS_BY_ROLE[application.subject_role]?.includes(item.documentType))) {
    return NextResponse.json({ error: "Choose evidence types that match the application category." }, { status: 400 });
  }

  const { data: existingEvidence, error: existingError } = await db.from("verification_evidence")
    .select("id,storage_path,upload_status").eq("application_id", applicationId);
  if (existingError) return NextResponse.json({ error: "Existing evidence could not be checked." }, { status: 500 });

  const uploadedCount = (existingEvidence ?? []).filter((item) => item.upload_status === "uploaded").length;
  if (uploadedCount + evidence.length > 3) return NextResponse.json({ error: "An application can contain no more than three documents." }, { status: 400 });

  const replaceable = (existingEvidence ?? []).filter((item) => item.upload_status !== "uploaded");
  if (replaceable.length) {
    await db.storage.from("spark-verification-evidence").remove(replaceable.map((item) => item.storage_path));
    await db.from("verification_evidence").delete().in("id", replaceable.map((item) => item.id));
  }

  try {
    const uploads = await createVerificationUploadLinks(db, applicationId, evidence);
    const { error: updateError } = await db.from("verification_applications")
      .update({ applicant_statement: statement, updated_at: new Date().toISOString() }).eq("id", applicationId);
    if (updateError) throw updateError;
    return NextResponse.json({ ok: true, applicationId, uploads, status: application.status });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Additional evidence could not be prepared." }, { status: 400 });
  }
}

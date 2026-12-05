import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getFounderPortalSetting } from "@/lib/founder/portal-settings";

export const runtime = "nodejs";
const bucket = "institution-applications";
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
const clean = (value: FormDataEntryValue | null, max = 180) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";

export async function GET() {
  try {
    const { profile } = await requireAcademyUser(["institution_owner"]);
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("institutions").select("id,name,legal_name,registration_number,institution_type,country,region,physical_address,official_email,official_phone,website,representative_name,representative_title,application_reference,application_status,requested_information,application_submitted_at,trial_ends_at").eq("created_by", profile.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ application: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: message === "UNAUTHENTICATED" ? "Sign in required." : "Application status unavailable." }, { status: message === "UNAUTHENTICATED" ? 401 : 403 });
  }
}

export async function POST(request: Request) {
  const uploadedPaths: string[] = [];
  try {
    const { profile } = await requireAcademyUser(["institution_owner"]);
    if (!(await getFounderPortalSetting("institutionApplicationsEnabled"))) {
      return NextResponse.json({ error: "Institution applications are temporarily closed." }, { status: 403 });
    }
    const form = await request.formData();
    const name = clean(form.get("name"), 140);
    const legalName = clean(form.get("legalName"), 180);
    const registrationNumber = clean(form.get("registrationNumber"), 100);
    const institutionType = clean(form.get("institutionType"), 60);
    const country = clean(form.get("country"), 80);
    const region = clean(form.get("region"), 100);
    const address = clean(form.get("address"), 240);
    const officialEmail = clean(form.get("officialEmail"), 180).toLowerCase();
    const phone = clean(form.get("phone"), 30);
    const website = clean(form.get("website"), 220);
    const representativeName = clean(form.get("representativeName"), 120);
    const representativeTitle = clean(form.get("representativeTitle"), 100);
    const registrationFile = form.get("registrationCertificate");
    const accreditationFile = form.get("accreditationDocument");
    if (name.length < 2 || legalName.length < 2 || registrationNumber.length < 2 ||
        !["school","college","university","training_centre","corporate","nonprofit","other"].includes(institutionType) ||
        country.length < 2 || region.length < 2 || address.length < 5 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail) ||
        !/^\+?[0-9 ()-]{7,20}$/.test(phone) || representativeName.length < 2 || representativeTitle.length < 2) {
      return NextResponse.json({ error: "Complete all required institution, contact and representative fields with valid details." }, { status: 400 });
    }
    if (website && !/^https:\/\//i.test(website)) {
      return NextResponse.json({ error: "Enter the institution website with https://, or leave it blank." }, { status: 400 });
    }
    if (!(registrationFile instanceof File) || registrationFile.size < 1 ||
        registrationFile.size > 10 * 1024 * 1024 || !allowedTypes.has(registrationFile.type)) {
      return NextResponse.json({ error: "Upload the institution registration certificate as a PDF, JPG or PNG (maximum 10 MB)." }, { status: 400 });
    }
    if (accreditationFile instanceof File && accreditationFile.size > 0 &&
        (accreditationFile.size > 10 * 1024 * 1024 || !allowedTypes.has(accreditationFile.type))) {
      return NextResponse.json({ error: "The accreditation document must be a PDF, JPG or PNG (maximum 10 MB)." }, { status: 400 });
    }
    const totalDocumentBytes = (registrationFile instanceof File ? registrationFile.size : 0) + (accreditationFile instanceof File ? accreditationFile.size : 0);
    if (totalDocumentBytes > 4 * 1024 * 1024) {
      return NextResponse.json({ error: "Keep the combined size of all uploaded documents below 4 MB." }, { status: 413 });
    }

    const db = createSupabaseAdminClient();
    const { data: existing, error: existingError } = await db.from("institutions")
      .select("id,application_status,application_reference")
      .eq("created_by", profile.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (existingError) throw existingError;
    if (existing && !["pending","more_information_required"].includes(existing.application_status)) {
      return NextResponse.json({ error: "An application already exists for this account. Track its status in the institution portal or contact Academy support." }, { status: 409 });
    }

    const reference = existing?.application_reference || `SSA-IAP-${new Date().getUTCFullYear()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
    const payload = {
      name, legal_name: legalName, registration_number: registrationNumber, institution_type: institutionType,
      country, region, physical_address: address, official_email: officialEmail, official_phone: phone,
      website: website || null, representative_name: representativeName, representative_title: representativeTitle,
      application_reference: reference, application_status: "pending", application_submitted_at: new Date().toISOString(),
      review_notes: null, requested_information: null, more_info_requested_at: null,
    };
    let institutionId = existing?.id;
    if (institutionId) {
      const { error } = await db.from("institutions").update(payload).eq("id", institutionId);
      if (error) throw error;
    } else {
      const { data, error } = await db.from("institutions").insert({ ...payload, created_by: profile.id }).select("id").single();
      if (error) throw error;
      institutionId = data.id;
    }

    const docs: { label: string; path: string; fileName: string; contentType: string; size: number }[] = [];
    const files = [
      { file: registrationFile, label: "Institution registration certificate", key: "registration" },
      { file: accreditationFile, label: "Accreditation / operating approval", key: "accreditation" },
    ];
    for (const item of files) {
      if (!(item.file instanceof File) || item.file.size === 0) continue;
      const safeName = item.file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100);
      const path = `${profile.id}/${institutionId}/${item.key}-${crypto.randomUUID()}-${safeName}`;
      const { error } = await db.storage.from(bucket).upload(path, Buffer.from(await item.file.arrayBuffer()), {
        contentType: item.file.type, cacheControl: "3600", upsert: false,
      });
      if (error) throw error;
      uploadedPaths.push(path);
      docs.push({ label: item.label, path, fileName: item.file.name.slice(0,160), contentType: item.file.type, size: item.file.size });
    }
    const { data: previous } = await db.from("institutions").select("application_documents").eq("id", institutionId).single();
    const oldDocs = Array.isArray(previous?.application_documents) ? previous.application_documents : [];
    const { error: docsError } = await db.from("institutions").update({
      application_documents: [...oldDocs, ...docs],
    }).eq("id", institutionId);
    if (docsError) throw docsError;

    await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: existing ? "institution_application_resubmitted" : "institution_application_submitted",
      resource_type: "institution", resource_id: institutionId,
      metadata: { application_reference: reference, document_count: docs.length },
    });
    const { data: admins } = await db.from("profiles").select("id").eq("role", "admin").eq("account_status", "active");
    if (admins?.length) await db.from("notifications").insert(admins.map(admin => ({
      recipient_id: admin.id, notification_type: "institution_application",
      title: "New institution application",
      body: `${name} submitted application ${reference} for review.`,
      action_url: "/admin/institutions", metadata: { institutionId, applicationReference: reference },
    })));
    return NextResponse.json({ ok: true, applicationReference: reference, status: "pending" }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error("Institution application submission failed:", message);
    return NextResponse.json({ error: message === "UNAUTHENTICATED" ? "Sign in to your institution owner account before submitting." :
      message === "FORBIDDEN" ? "This application route is reserved for institution owner accounts." :
      "The application could not be submitted. Check your details and try again." }, { status: message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 500 });
  }
}

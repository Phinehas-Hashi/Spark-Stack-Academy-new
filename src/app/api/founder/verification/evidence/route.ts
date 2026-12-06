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

  const evidenceId = new URL(request.url).searchParams.get("evidenceId") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(evidenceId)) {
    return NextResponse.json({ error: "Select a valid evidence document." }, { status: 400 });
  }

  const db = createSupabaseAdminClient();
  const { data: evidence, error } = await db.from("verification_evidence")
    .select("id,application_id,storage_path,original_filename,upload_status")
    .eq("id", evidenceId).maybeSingle();
  if (error || !evidence || evidence.upload_status !== "uploaded") {
    return NextResponse.json({ error: "The uploaded evidence document could not be found." }, { status: 404 });
  }

  const { data, error: signedError } = await db.storage.from("spark-verification-evidence")
    .createSignedUrl(evidence.storage_path, 60, { download: evidence.original_filename });
  if (signedError || !data?.signedUrl) return NextResponse.json({ error: "A secure evidence preview could not be created." }, { status: 500 });

  const { error: auditError } = await db.from("audit_logs").insert({
    actor_profile_id: actor.profile.id,
    action: "spark_verification_evidence_accessed",
    resource_type: "verification_evidence",
    resource_id: evidence.id,
    metadata: { application_id: evidence.application_id },
  });
  if (auditError) console.error("Verification evidence access audit failed:", auditError.message);

  return NextResponse.json({ url: data.signedUrl, expiresInSeconds: 60 });
}

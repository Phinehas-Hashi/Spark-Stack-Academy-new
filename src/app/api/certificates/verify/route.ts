import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime = "nodejs";

function publicJson(payload: Record<string, unknown>, status = 200) {
  const response = publicJson(payload, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("code") || "";
  const code = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-F0-9]{32}$/.test(code)) return publicJson({ valid: false, status: "invalid", message: "Enter a valid certificate verification code." }, { status: 400 });
  const db = createSupabaseAdminClient();
  const { data: certificate, error } = await db.from("certificates")
    .select("id,certificate_number,verification_code,issued_at,status,student_id,course_id,replacement_count")
    .eq("verification_code", code).maybeSingle();
  if (error) return publicJson({ error: "Verification is temporarily unavailable." }, { status: 503 });
  if (certificate) {
    const [{ data: student }, { data: course }] = await Promise.all([
      db.from("profiles").select("full_name").eq("id", certificate.student_id).maybeSingle(),
      db.from("courses").select("title").eq("id", certificate.course_id).maybeSingle(),
    ]);
    const valid = certificate.status === "active";
    return publicJson({
      valid, status: valid ? "valid" : "revoked",
      certificateNumber: certificate.certificate_number, learnerName: student?.full_name || "Learner",
      courseTitle: course?.title || "Academy course", issuedAt: certificate.issued_at,
      replacementCount: certificate.replacement_count || 0,
      issuer: "Spark Stack Academy",
      message: valid ? "This certificate is authentic and currently active." : "This certificate has been revoked.",
    });
  }
  const { data: history, error: historyError } = await db.from("certificate_verification_history")
    .select("certificate_number,status,replacement_certificate_number,replaced_at")
    .eq("verification_code", code).maybeSingle();
  if (historyError) return publicJson({ error: "Verification is temporarily unavailable." }, { status: 503 });
  if (history?.status === "replaced") return publicJson({
    valid: false, status: "replaced", certificateNumber: history.certificate_number,
    replacementCertificateNumber: history.replacement_certificate_number,
    message: "This certificate has been replaced. Request the holder's current certificate.",
  });
  return publicJson({ valid: false, status: "not_found", message: "No certificate matches this verification code." }, { status: 404 });
}

import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const blocked = await getMaintenanceBlock(profile, "certificates", "critical_write");
    if (blocked) return NextResponse.json({ error: blocked.message }, { status: 503 });
    const body = await request.json() as { certificateId?: string; reason?: string };
    const certificateId = String(body.certificateId || "");
    const reason = String(body.reason || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(certificateId) || reason.length < 10 || reason.length > 500)
      return NextResponse.json({ error: "Select a certificate and provide a reason of 10–500 characters." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { data: certificate } = await db.from("certificates").select("id,status").eq("id", certificateId).eq("student_id", profile.id).maybeSingle();
    if (!certificate || certificate.status !== "active") return NextResponse.json({ error: "Only your active certificates can be replaced." }, { status: 404 });
    const { data: existing } = await db.from("certificate_replacement_requests").select("id,status").eq("certificate_id", certificateId).eq("student_id", profile.id).eq("status", "requested").maybeSingle();
    if (existing) return NextResponse.json({ request: existing, reused: true });
    const { data, error } = await db.from("certificate_replacement_requests").insert({ certificate_id: certificateId, student_id: profile.id, reason }).select("id,status,created_at").single();
    if (error) throw error;
    await db.from("audit_logs").insert({ actor_profile_id: profile.id, action: "certificate_replacement_requested", resource_type: "certificate_replacement_requests", resource_id: data.id, metadata: { certificate_id: certificateId } });
    return NextResponse.json({ request: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Certificate replacement request could not be submitted." }, { status: 400 });
  }
}

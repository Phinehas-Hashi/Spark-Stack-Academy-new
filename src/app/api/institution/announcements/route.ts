import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { requireInstitutionPermission } from "@/lib/institution/permissions";

export const runtime = "nodejs";
const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
    const body = await request.json() as { institutionId?: string; title?: string; body?: string; audience?: string };
    const institutionId = String(body.institutionId ?? "");
    if (!UUID.test(institutionId)) return NextResponse.json({ error: "Select an institution workspace." }, { status: 400 });
    const { db } = await requireInstitutionPermission(profile.id, institutionId, "communications.manage");
    const maintenance = await getMaintenanceBlock(profile, "institution_management", "critical_write");
    if (maintenance) return NextResponse.json({ error: maintenance.message, maintenance }, { status: 503 });

    const title = String(body.title ?? "").trim();
    const message = String(body.body ?? "").trim();
    const audience = String(body.audience ?? "institution");
    if (title.length < 3 || title.length > 140 || message.length < 5 || message.length > 5000 ||
        !["institution", "students"].includes(audience)) {
      return NextResponse.json({ error: "Enter a valid title, message and institution audience." }, { status: 400 });
    }

    const { data: item, error } = await db.from("announcements").insert({
      institution_id: institutionId, created_by: profile.id, title, body: message,
      audience, published_at: new Date().toISOString(),
    }).select("id,title,body,audience,published_at,created_at").single();
    if (error) throw error;

    let recipientsQuery = db.from("institution_members").select("profile_id")
      .eq("institution_id", institutionId).eq("status", "active");
    if (audience === "students") recipientsQuery = recipientsQuery.eq("member_role", "student");
    const { data: memberRows, error: memberError } = await recipientsQuery.limit(5000);
    if (memberError) throw memberError;
    const recipientIds = [...new Set((memberRows ?? []).map(row => row.profile_id).filter(id => id !== profile.id))];
    if (recipientIds.length) {
      const { error: notificationError } = await db.from("notifications").insert(recipientIds.map(recipient_id => ({
        recipient_id, notification_type: "institution_announcement", title,
        body: message.slice(0, 1000), action_url: "/student/announcements",
        metadata: { institution_id: institutionId, announcement_id: item.id, audience },
      })));
      if (notificationError) console.error("Institution announcement notifications could not all be queued:", notificationError.message);
    }
    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: "institution_announcement_published",
      resource_type: "announcements", resource_id: item.id,
      metadata: { institution_id: institutionId, audience, recipient_count: recipientIds.length },
    });
    if (auditError) console.error("Institution announcement audit event failed:", auditError.message);
    return NextResponse.json({ success: true, announcement: item, notified: recipientIds.length }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401
      : message === "INSTITUTION_SELECTION_REQUIRED" ? 400
      : ["INSTITUTION_ACCESS_DENIED", "INSTITUTION_PERMISSION_DENIED", "FORBIDDEN"].includes(message) ? 403 : 500;
    return NextResponse.json({ error: status === 403 ? "You do not have permission to publish institution announcements."
      : status === 401 ? "Sign in to publish an institution announcement."
      : status === 400 ? "Select a valid institution workspace."
      : "The institution announcement service is unavailable." }, { status });
  }
}

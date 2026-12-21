import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { academyEmailTemplate, queueAcademyEmail } from "@/lib/email/brevo";

export async function POST(request: Request) {
  const back = new URL("/admin/institutions", request.url);
  try {
    const { profile } = await requireAcademyUser(["admin"]);
    const form = await request.formData();
    const id = String(form.get("institutionId") || "");
    const action = String(form.get("action") || "");
    const reason = String(form.get("reason") || "").trim();

    if (!/^[0-9a-f-]{36}$/i.test(id) ||
        !["review", "approve", "reject", "request_info"].includes(action) ||
        ((action === "reject" || action === "request_info") && reason.length < 5)) {
      back.searchParams.set("error", "invalid");
      return NextResponse.redirect(back, 303);
    }

    const db = createSupabaseAdminClient();
    const { data: institution } = await db.from("institutions").select("id,name,official_email,created_by").eq("id", id).maybeSingle();
    const { data, error } = await db.rpc("apply_institution_review", {
      p_institution_id: id,
      p_action: action,
      p_reason: reason || null,
      p_actor_profile_id: profile.id,
    });

    if (error) throw error;
    const result = data as { status?: string } | null;

    if (result?.status === "invalid_transition") {
      back.searchParams.set("error", "state");
    } else if (result?.status === "not_found") {
      back.searchParams.set("error", "not_found");
    } else if (result?.status !== "updated") {
      back.searchParams.set("error", "failed");
    } else {
      back.searchParams.set("updated", "1");
      if (institution?.official_email && ["approve", "reject", "request_info"].includes(action)) {
        try {
          const subject = action === "approve" ? "Institution application approved" : action === "reject" ? "Institution application update" : "More information required for your Academy application";
          const message = action === "approve" ? `Your institution ${institution.name} has been approved to proceed with Spark Stack Academy onboarding.` : action === "reject" ? `Your institution application for ${institution.name} was not approved. Reviewer note: ${reason}` : `We need additional information to continue reviewing your institution application for ${institution.name}. Reviewer note: ${reason}`;
          const template = academyEmailTemplate(subject, message);
          const { data: owner } = institution.created_by ? await db.from("profiles").select("id,firebase_uid").eq("id", institution.created_by).maybeSingle() : { data: null };
          await queueAcademyEmail({ to: institution.official_email, firebaseUid: owner?.firebase_uid, profileId: owner?.id, category: "transactional", subject, ...template, dedupeKey: `institution-review:${id}:${action}:${new Date().toISOString().slice(0, 10)}` });
        } catch (emailError) {
          console.error("Institution review email could not be queued:", emailError instanceof Error ? emailError.message : "Unknown error");
        }
      }
    }
  } catch (error) {
    console.error("Institution review action failed:", error instanceof Error ? error.message : "Unknown error");
    back.searchParams.set("error", "failed");
  }

  return NextResponse.redirect(back, 303);
}

import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const back = new URL("/admin/institutions", request.url);
  try {
    const { profile } = await requireAcademyUser(["admin"]);
    const form = await request.formData();
    const id = String(form.get("institutionId") || "");
    const action = String(form.get("action") || "");
    const reason = String(form.get("reason") || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(id) ||
        !["review","approve","reject","request_info"].includes(action) ||
        ((action === "reject" || action === "request_info") && reason.length < 5)) {
      back.searchParams.set("error", "invalid");
      return NextResponse.redirect(back, 303);
    }
    const db = createSupabaseAdminClient();
    const { data: item, error: lookupError } = await db.from("institutions")
      .select("id,name,created_by,application_status,trial_started_at,billing_status")
      .eq("id", id).maybeSingle();
    if (lookupError || !item) throw lookupError || new Error("Application not found");
    const from = item.application_status;
    const to = action === "review" && from === "pending" ? "under_review" :
      action === "approve" && from === "under_review" ? "approved" :
      action === "reject" && from === "under_review" ? "rejected" :
      action === "request_info" && from === "under_review" ? "more_information_required" : null;
    if (!to) {
      back.searchParams.set("error", "state");
      return NextResponse.redirect(back, 303);
    }
    const now = new Date();
    const update: Record<string, unknown> = { application_status: to };
    if (action === "request_info") {
      update.requested_information = reason;
      update.more_info_requested_at = now.toISOString();
      update.review_notes = reason;
    }
    if (action === "reject") update.review_notes = reason;
    if (to === "approved" && !["current","past_due"].includes(item.billing_status)) update.billing_status = "trial";
    if (to === "approved" && !item.trial_started_at) {
      update.trial_started_at = now.toISOString();
      update.trial_ends_at = new Date(now.getTime() + 14 * 86400000).toISOString();
    }
    const { data: changed, error } = await db.from("institutions").update(update)
      .eq("id", id).eq("application_status", from).select("id").maybeSingle();
    if (error || !changed) throw error || new Error("Application status changed; refresh and review again.");

    if (to === "approved") {
      const { error: memberError } = await db.from("institution_members").upsert({
        institution_id: id, profile_id: item.created_by, member_role: "owner", status: "active",
      }, { onConflict: "institution_id,profile_id" });
      if (memberError) throw memberError;
    }
    await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: "institution_" + action,
      resource_type: "institution", resource_id: id,
      metadata: { from, to, reason: reason || null },
    });
    const body = to === "approved" ? item.name + " has been approved. Your 14-day onboarding trial has started." :
      to === "rejected" ? item.name + " was not approved. Reviewer note: " + reason :
      to === "more_information_required" ? "More information is required for " + item.name + ": " + reason :
      item.name + " has entered review.";
    await db.from("notifications").insert({
      recipient_id: item.created_by, notification_type: "institution_review",
      title: to === "more_information_required" ? "Additional information required" : "Institution application updated",
      body, action_url: "/institution", metadata: { institutionId: id, status: to },
    });
    back.searchParams.set("updated", "1");
  } catch (error) {
    console.error("Institution review action failed:", error instanceof Error ? error.message : "Unknown error");
    back.searchParams.set("error", "failed");
  }
  return NextResponse.redirect(back, 303);
}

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
        !["review", "approve", "reject", "request_info"].includes(action) ||
        ((action === "reject" || action === "request_info") && reason.length < 5)) {
      back.searchParams.set("error", "invalid");
      return NextResponse.redirect(back, 303);
    }

    const db = createSupabaseAdminClient();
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
    }
  } catch (error) {
    console.error("Institution review action failed:", error instanceof Error ? error.message : "Unknown error");
    back.searchParams.set("error", "failed");
  }

  return NextResponse.redirect(back, 303);
}

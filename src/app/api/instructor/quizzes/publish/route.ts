import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f-]{36}$/i;
export async function POST(request: Request) {
  const form = await request.formData();
  const id = String(form.get("quizId") || "");
  const back = new URL("/instructor/quizzes", request.url);
  if (!uuid.test(id)) return NextResponse.redirect(back, 303);
  try {
    const { profile } = await requireAcademyUser(["instructor"]);
    const maintenance = await getMaintenanceBlock(profile, "course_publishing", "critical_write");
    if (maintenance) { back.searchParams.set("maintenance", "1"); return NextResponse.redirect(back, 303); }
    const db = createSupabaseAdminClient();
    const { data: quiz } = await db.from("quizzes").select("id,status,is_paid,pricing_key,course_id").eq("id", id).eq("instructor_id", profile.id).maybeSingle();
    if (!quiz || quiz.status !== "draft") return NextResponse.redirect(back, 303);
    if (quiz.is_paid) {
      const { data: price } = await db.from("commercial_price_catalogue").select("status,amount_kes").eq("price_key", quiz.pricing_key).maybeSingle();
      if (!price || price.status !== "approved" || !price.amount_kes) { back.searchParams.set("error", "price-not-approved"); return NextResponse.redirect(back, 303); }
    }
    const { count } = await db.from("quiz_questions").select("id", { count: "exact", head: true }).eq("quiz_id", id);
    if (!count) return NextResponse.redirect(back, 303);
    const { error } = await db.from("quizzes").update({ status: "published", published_at: new Date().toISOString() }).eq("id", id).eq("instructor_id", profile.id).eq("status", "draft");
    if (error) throw error;
    back.searchParams.set("published", "1");
    return NextResponse.redirect(back, 303);
  } catch {
    back.searchParams.set("error", "publish-failed");
    return NextResponse.redirect(back, 303);
  }
}
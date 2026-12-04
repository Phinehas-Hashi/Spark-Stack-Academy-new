import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const form = await request.formData();
  const title = String(form.get("title") || "").trim();
  const description = String(form.get("description") || "").trim();
  const level = String(form.get("level") || "Beginner");
  const delivery = String(form.get("deliveryMode") || "recorded");
  const rawPrice = String(form.get("priceKes") || "0").trim();
  const priceKes = Number(rawPrice);
  const back = new URL("/instructor/courses", request.url);

  if (
    title.length < 4 || title.length > 120 ||
    description.length < 20 || description.length > 5000 ||
    !["Beginner", "Intermediate", "Professional"].includes(level) ||
    !["recorded", "hybrid"].includes(delivery) ||
    !Number.isFinite(priceKes) || priceKes < 0 || priceKes > 10_000_000 ||
    !/^\d+(\.\d{1,2})?$/.test(rawPrice)
  ) {
    back.searchParams.set("error", "invalid");
    return NextResponse.redirect(back, 303);
  }

  try {
    const { profile } = await requireAcademyUser(["instructor"]);
    const blocked = await getMaintenanceBlock(profile, "course_publishing", "critical_write");
    if (blocked) { back.searchParams.set("error", "maintenance"); return NextResponse.redirect(back, 303); }
    const slug = title.toLowerCase().normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
      .slice(0, 90) + "-" + crypto.randomUUID().slice(0, 8);

    const { error } = await createSupabaseAdminClient().from("courses").insert({
      instructor_id: profile.id,
      title,
      slug,
      description,
      level,
      delivery_mode: delivery,
      price_kes: priceKes,
      status: "draft",
    });

    if (error) throw error;
    back.searchParams.set("created", "1");
    return NextResponse.redirect(back, 303);
  } catch {
    back.searchParams.set("error", "create-failed");
    return NextResponse.redirect(back, 303);
  }
}

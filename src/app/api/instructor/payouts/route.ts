import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const back = new URL("/instructor/earnings", request.url);
  const form = await request.formData();
  let phone = String(form.get("mpesaPhone") || "").replace(/[\\s-]/g, "");
  if (!/^(?:\\+?254|0)?[17][0-9]{8}$/.test(phone)) {
    back.searchParams.set("error", "phone");
    return NextResponse.redirect(back, 303);
  }
  if (phone.startsWith("0")) phone = "254" + phone.slice(1);
  else if (phone.startsWith("+")) phone = phone.slice(1);
  else if (!phone.startsWith("254")) phone = "254" + phone;
  try {
    const { profile } = await requireAcademyUser(["instructor"]);
    const maintenance = await getMaintenanceBlock(profile, "instructor_payouts", "critical_write");
    if (maintenance) {
      back.searchParams.set("maintenance", "1");
      return NextResponse.redirect(back, 303);
    }
    const db = createSupabaseAdminClient();
    const { data, error } = await db.rpc("request_instructor_payout", {
      p_instructor_id: profile.id,
      p_mpesa_phone: phone,
    });
    if (error || !data?.success) {
      back.searchParams.set("error", "balance");
      return NextResponse.redirect(back, 303);
    }
    back.searchParams.set("requested", "1");
    back.searchParams.set("amount", String(data.amount_kes));
    return NextResponse.redirect(back, 303);
  } catch {
    back.searchParams.set("error", "failed");
    return NextResponse.redirect(back, 303);
  }
}

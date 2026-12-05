import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("digital_product_purchases")
      .select("id,product_id,amount_kes,currency,source,status,purchased_at,product:digital_products(id,title,description,category,file_name,file_size_bytes)")
      .eq("student_id", profile.id).eq("status", "granted")
      .order("purchased_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ purchases: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 503;
    return NextResponse.json({ error: status === 401 ? "Sign in to view your digital library." : "Your digital library is temporarily unavailable. The purchase setup may still be pending." }, { status });
  }
}

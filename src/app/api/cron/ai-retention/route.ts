import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  if (!secret) return NextResponse.json({ error: "Retention job is not configured." }, { status: 503 });
  const expected = Buffer.from("Bearer " + secret);
  const supplied = Buffer.from(authorization);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }

  const db = createSupabaseAdminClient();
  const { count, error } = await db.from("ai_conversations").delete({ count: "exact" })
    .lte("expires_at", new Date().toISOString());
  if (error) {
    console.error("Spark AI retention cleanup failed:", error.code);
    return NextResponse.json({ error: "Retention cleanup failed." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, deletedConversations: count ?? 0 });
}

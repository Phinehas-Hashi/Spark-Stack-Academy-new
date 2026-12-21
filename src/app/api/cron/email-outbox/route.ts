import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { deliverClaimedAcademyEmail } from "@/lib/email/brevo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.EMAIL_OUTBOX_CRON_SECRET || process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!process.env.BREVO_API_KEY) {
    return NextResponse.json({ error: "Email provider is not configured." }, { status: 503 });
  }
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("claim_email_outbox_batch", { p_limit: 25 });
  if (error) {
    console.error("Email outbox claim failed:", error.message);
    return NextResponse.json({ error: "Email queue is temporarily unavailable." }, { status: 503 });
  }
  const rows = (data || []) as Array<{
    id: string; recipient_email: string; subject: string; html_body: string; text_body: string; attempts: number;
  }>;
  const outcomes = await Promise.all(rows.map(deliverClaimedAcademyEmail));
  return NextResponse.json({
    processed: rows.length,
    sent: outcomes.filter(Boolean).length,
    retryingOrFailed: outcomes.filter((sent) => !sent).length,
  });
}

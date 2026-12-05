import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(secret ? "Bearer " + secret : "");
  if (!secret) return NextResponse.json({ error: "Cron is not configured." }, { status: 503 });
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }
  const token = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;
  if (!token) return NextResponse.json({ error: "Gateway authentication is not configured." }, { status: 503 });

  const db = createSupabaseAdminClient();
  const { data: pending, error } = await db.from("ai_usage_events")
    .select("id,generation_id")
    .in("outcome", ["completed_unpriced","interrupted","started"])
    .lt("created_at", new Date(Date.now() - 2 * 60 * 1000).toISOString())
    .not("generation_id", "is", null)
    .is("estimated_cost_usd", null)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) return NextResponse.json({ error: "Usage reconciliation query failed." }, { status: 503 });

  let reconciled = 0;
  for (const row of pending ?? []) {
    if (!row.generation_id) continue;
    try {
      const response = await fetch("https://ai-gateway.vercel.sh/v1/generation?id=" + encodeURIComponent(row.generation_id), {
        headers: { Authorization: "Bearer " + token }, cache: "no-store",
      });
      if (!response.ok) continue;
      const payload = await response.json() as Record<string, unknown>;
      const info = (payload.data && typeof payload.data === "object" ? payload.data : payload) as Record<string, unknown>;
      const rawCost = info.totalCost ?? info.total_cost ?? info.cost;
      if (typeof rawCost !== "number" || !Number.isFinite(rawCost)) continue;
      const { error: updateError } = await db.from("ai_usage_events").update({
        estimated_cost_usd: rawCost,
        provider_name: typeof info.providerName === "string" ? info.providerName : typeof info.provider_name === "string" ? info.provider_name : null,
        input_tokens: Number(info.promptTokens ?? info.tokens_prompt ?? 0),
        output_tokens: Number(info.completionTokens ?? info.tokens_completion ?? 0),
        latency_ms: typeof info.latency === "number" ? info.latency : null,
        outcome: "completed",
      }).eq("id", row.id).is("estimated_cost_usd", null);
      if (!updateError) reconciled++;
    } catch {
      // Keep the row pending; budget reservations fail closed until cost is known.
    }
  }
  return NextResponse.json({ ok: true, checked: pending?.length ?? 0, reconciled });
}

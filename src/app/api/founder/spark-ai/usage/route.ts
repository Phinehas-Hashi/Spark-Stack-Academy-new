import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const now = new Date();
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const { data, error, count } = await db.from("ai_usage_events")
      .select("id,profile_id,model_id,provider_name,input_tokens,output_tokens,estimated_cost_usd,outcome,latency_ms,created_at", { count: "exact" })
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(10000);
    if (error) throw error;
    if ((count ?? 0) > 10000) return NextResponse.json({ error: "Usage history exceeds the dashboard query window. Use Gateway reporting for the full period." }, { status: 503 });

    
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const rows = data ?? [];
    const sum = (items: typeof rows) => ({
      requests: items.length,
      inputTokens: items.reduce((total, row) => total + (row.input_tokens ?? 0), 0),
      outputTokens: items.reduce((total, row) => total + (row.output_tokens ?? 0), 0),
      spendUsd: items.some((row) => row.outcome === "completed_unpriced" || row.outcome === "interrupted" || (row.outcome === "completed" && row.estimated_cost_usd === null) || (row.outcome === "started" && new Date(row.created_at).getTime() < Date.now() - 2 * 60 * 1000))
        ? null
        : items.filter((row) => row.outcome === "completed").reduce((total, row) => total + Number(row.estimated_cost_usd ?? 0), 0),
      unpricedRequests: items.filter((row) => row.outcome === "completed_unpriced" || row.outcome === "interrupted" || (row.outcome === "completed" && row.estimated_cost_usd === null) || (row.outcome === "started" && new Date(row.created_at).getTime() < Date.now() - 2 * 60 * 1000)).length,
    });
    const daily = sum(rows.filter((row) => new Date(row.created_at) >= dayStart));
    const monthly = sum(rows.filter((row) => new Date(row.created_at) >= monthStart));
    const recent = rows.slice(0, 25).map((row) => ({
      id: row.id,
      learner: row.profile_id,
      model: row.model_id,
      provider: row.provider_name,
      inputTokens: row.input_tokens ?? 0,
      outputTokens: row.output_tokens ?? 0,
      costUsd: row.estimated_cost_usd === null ? null : Number(row.estimated_cost_usd),
      outcome: row.outcome,
      latencyMs: row.latency_ms,
      createdAt: row.created_at,
    }));
    return NextResponse.json({ daily, monthly, recent, measuredSince: since, source: "Spark AI server usage ledger" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 503;
    return NextResponse.json({ error: status === 503 ? "Spark AI usage ledger is not available. Apply the Founder governance migration first." : "Founder authorization is required." }, { status });
  }
}

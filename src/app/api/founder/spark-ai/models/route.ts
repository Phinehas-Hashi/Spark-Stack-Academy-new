import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type GatewayModel = {
  id: string;
  name?: string;
  description?: string;
  context_window?: number;
  max_tokens?: number;
  type?: string;
  modalities?: { input?: string[]; output?: string[] };
  pricing?: { input?: string; output?: string };
};

export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const token = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;
    if (!token) return NextResponse.json({ error: "Gateway authentication is not configured." }, { status: 503 });
    const response = await fetch("https://ai-gateway.vercel.sh/v1/models", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
    });
    if (!response.ok) return NextResponse.json({ error: "The live Gateway model catalogue is unavailable." }, { status: 502 });
    const payload = await response.json() as { data?: GatewayModel[] };
    const models = (payload.data ?? []).filter((item) =>
      typeof item.id === "string" &&
      item.type === "language" &&
      (item.modalities?.input ?? []).includes("text") &&
      (item.modalities?.output ?? []).includes("text")
    ).map((item) => ({
      id: item.id,
      name: item.name ?? item.id,
      description: item.description ?? "",
      contextWindow: item.context_window ?? null,
      maxTokens: item.max_tokens ?? null,
      inputPricePerToken: item.pricing?.input ?? null,
      outputPricePerToken: item.pricing?.output ?? null,
    })).sort((a, b) => a.id.localeCompare(b.id));
    return NextResponse.json({ models, count: models.length, source: "live Vercel AI Gateway model catalogue" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 500;
    return NextResponse.json({ error: "Founder authorization is required." }, { status });
  }
}

import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProviderSettings = {
  mpesa?: Record<string, unknown>;
  paypal?: Record<string, unknown>;
  xdigitex?: { enabled?: boolean; currency?: string; gateways?: string[] };
};

function fail(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 500;
  return NextResponse.json(
    { error: status === 401 ? "Sign in with the Founder account." : status === 403 ? "Founder authorization is required." : "Payment provider settings are temporarily unavailable." },
    { status },
  );
}

export async function PATCH(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["founder"]);
    const body = await request.json() as { enabled?: unknown; gateway?: unknown; gatewayEnabled?: unknown; reason?: unknown };
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 10 || reason.length > 300) {
      return NextResponse.json({ error: "Provide a change reason between 10 and 300 characters." }, { status: 400 });
    }

    const db = createSupabaseAdminClient();
    const { data: row, error: readError } = await db.from("commercial_settings")
      .select("value").eq("setting_key", "payment_providers").maybeSingle();
    if (readError) throw readError;
    const current = (row?.value ?? {}) as ProviderSettings;
    const existing = current.xdigitex ?? { enabled: false, currency: "KES", gateways: ["card", "mobile"] };
    const gateways = new Set((existing.gateways ?? []).filter((item): item is string => item === "card" || item === "mobile"));

    let enabled = existing.enabled === true;
    if (typeof body.enabled === "boolean") {
      if (body.enabled) {
        const credentialsReady = Boolean(process.env.XDIGITEX_API_KEY);
        const merchantApproved = process.env.XDIGITEX_KYC_APPROVED === "true";
        if (!credentialsReady || !merchantApproved) {
          return NextResponse.json({
            error: "Activation is locked. Confirm Xdigitex merchant KYC approval and configure XDIGITEX_API_KEY in Production first.",
            readiness: { credentialsReady, merchantApproved },
          }, { status: 409 });
        }
        if (gateways.size === 0) return NextResponse.json({ error: "Enable at least one payment method before activating Xdigitex." }, { status: 400 });
      }
      enabled = body.enabled;
    } else if (body.gateway === "card" || body.gateway === "mobile") {
      if (typeof body.gatewayEnabled !== "boolean") return NextResponse.json({ error: "Choose whether to enable or disable this gateway." }, { status: 400 });
      if (body.gatewayEnabled) gateways.add(body.gateway);
      else gateways.delete(body.gateway);
      if (enabled && gateways.size === 0) enabled = false;
    } else {
      return NextResponse.json({ error: "Choose a valid provider or gateway change." }, { status: 400 });
    }

    const nextValue: ProviderSettings = {
      ...current,
      xdigitex: { ...existing, enabled, currency: "KES", gateways: [...gateways] },
    };
    const { error: updateError } = await db.from("commercial_settings").upsert({
      setting_key: "payment_providers",
      value: nextValue,
      description: "Founder-controlled payment provider availability and gateway configuration.",
      updated_by: profile.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: "setting_key" });
    if (updateError) throw updateError;

    const action = typeof body.enabled === "boolean"
      ? (enabled ? "xdigitex_provider_enabled" : "xdigitex_provider_disabled")
      : (body.gatewayEnabled ? "xdigitex_gateway_enabled" : "xdigitex_gateway_disabled");
    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profile.id,
      action,
      resource_type: "payment_provider",
      resource_id: "xdigitex",
      metadata: { enabled, gateways: [...gateways], changed_gateway: body.gateway ?? null, reason },
    });
    if (auditError) throw auditError;

    return NextResponse.json({ success: true, provider: nextValue.xdigitex });
  } catch (error) {
    return fail(error);
  }
}

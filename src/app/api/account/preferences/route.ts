import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULTS = {
  notification_preferences: { in_app: true, email: false, course_updates: true, assignment_updates: true, payment_updates: true, announcements: true, security_alerts: true, maintenance_alerts: true, weekly_digest: false },
  appearance: { theme: "system", compact_mode: false },
  timezone: "Africa/Nairobi",
};
const notificationKeys = Object.keys(DEFAULTS.notification_preferences);
const themes = ["system", "light", "dark"];

async function getUser() {
  return requireAcademyUser();
}

export async function GET() {
  try {
    const { identity } = await getUser();
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("account_preferences").select("notification_preferences,appearance,timezone,updated_at").eq("firebase_uid", identity.uid).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ preferences: { ...DEFAULTS, ...(data || {}), notification_preferences: { ...DEFAULTS.notification_preferences, ...(data?.notification_preferences || {}) }, appearance: { ...DEFAULTS.appearance, ...(data?.appearance || {}) } } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load preferences.";
    return NextResponse.json({ error: message }, { status: message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const { identity } = await getUser();
    const body = await request.json();
    const incomingNotifications = body?.notification_preferences || {};
    const incomingAppearance = body?.appearance || {};
    const notification_preferences = Object.fromEntries(notificationKeys.map(key => [key, typeof incomingNotifications[key] === "boolean" ? incomingNotifications[key] : DEFAULTS.notification_preferences[key as keyof typeof DEFAULTS.notification_preferences]]));
    const theme = themes.includes(incomingAppearance.theme) ? incomingAppearance.theme : "system";
    const compact_mode = typeof incomingAppearance.compact_mode === "boolean" ? incomingAppearance.compact_mode : false;
    const timezone = typeof body?.timezone === "string" && /^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+){0,2}$/.test(body.timezone) && body.timezone.length <= 80 ? body.timezone : "Africa/Nairobi";
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("account_preferences").upsert({ firebase_uid: identity.uid, notification_preferences, appearance: { theme, compact_mode }, timezone, updated_at: new Date().toISOString() }, { onConflict: "firebase_uid" }).select("notification_preferences,appearance,timezone,updated_at").single();
    if (error) throw error;
    return NextResponse.json({ ok: true, preferences: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save preferences.";
    return NextResponse.json({ error: message }, { status: message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 500 });
  }
}

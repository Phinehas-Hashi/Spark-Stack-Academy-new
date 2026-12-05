import "server-only";
import { FOUNDER_CONFIG_DEFAULTS } from "@/lib/founder/configuration";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type FounderSecuritySettings = {
  sessionHours: number;
  maxLoginAttempts: number;
  lockoutMinutes: number;
  requireVerifiedEmail: boolean;
  notifyPrivilegedChanges: boolean;
  adminInvitationHours: number;
};

const defaults: FounderSecuritySettings = {
  sessionHours: Number(FOUNDER_CONFIG_DEFAULTS.security.sessionHours),
  maxLoginAttempts: Number(FOUNDER_CONFIG_DEFAULTS.security.maxLoginAttempts),
  lockoutMinutes: Number(FOUNDER_CONFIG_DEFAULTS.security.lockoutMinutes),
  requireVerifiedEmail: Boolean(FOUNDER_CONFIG_DEFAULTS.security.requireVerifiedEmail),
  notifyPrivilegedChanges: Boolean(FOUNDER_CONFIG_DEFAULTS.security.notifyPrivilegedChanges),
  adminInvitationHours: Number(FOUNDER_CONFIG_DEFAULTS.security.adminInvitationHours),
};

function boundedInteger(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;
}

export async function getFounderSecuritySettings(): Promise<FounderSecuritySettings> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("founder_configuration")
    .select("config_value")
    .eq("config_key", "security")
    .maybeSingle();

  if (error) throw error;
  const saved = data?.config_value && typeof data.config_value === "object" && !Array.isArray(data.config_value)
    ? data.config_value as Record<string, unknown>
    : {};

  return {
    sessionHours: boundedInteger(saved.sessionHours, defaults.sessionHours, 1, 72),
    maxLoginAttempts: boundedInteger(saved.maxLoginAttempts, defaults.maxLoginAttempts, 3, 20),
    lockoutMinutes: boundedInteger(saved.lockoutMinutes, defaults.lockoutMinutes, 5, 240),
    requireVerifiedEmail: typeof saved.requireVerifiedEmail === "boolean" ? saved.requireVerifiedEmail : defaults.requireVerifiedEmail,
    notifyPrivilegedChanges: typeof saved.notifyPrivilegedChanges === "boolean" ? saved.notifyPrivilegedChanges : defaults.notifyPrivilegedChanges,
    adminInvitationHours: boundedInteger(saved.adminInvitationHours, defaults.adminInvitationHours, 1, 168),
  };
}

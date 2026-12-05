import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type FounderPortalSetting =
  | "studentRegistrationEnabled"
  | "instructorApplicationsEnabled"
  | "institutionApplicationsEnabled"
  | "publicMarketplaceEnabled";

const defaults: Record<FounderPortalSetting, boolean> = {
  studentRegistrationEnabled: true,
  instructorApplicationsEnabled: true,
  institutionApplicationsEnabled: true,
  publicMarketplaceEnabled: true,
};

export async function getFounderPortalSetting(key: FounderPortalSetting): Promise<boolean> {
  const { data, error } = await createSupabaseAdminClient()
    .from("founder_configuration")
    .select("config_value")
    .eq("config_key", "portals")
    .maybeSingle();

  if (error) throw error;
  if (!data) return defaults[key];

  const configuration = data.config_value as Record<string, unknown> | null;
  const value = configuration?.[key];
  return typeof value === "boolean" ? value : defaults[key];
}

import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type MaintenanceOperation = "read" | "write" | "critical_write";
export type MaintenanceProfile = { id: string; role: string };
export type MaintenanceBlock = {
  title: string;
  message: string;
  mode: string;
  endsAt: string;
  reason?: "maintenance" | "security";
};

const rolePortal: Record<string, string> = {
  student: "student",
  instructor: "instructor",
  admin: "admin",
  founder: "founder",
  institution_owner: "institution",
  institution_staff: "institution",
};

export async function getMaintenanceBlock(
  profile: MaintenanceProfile,
  service: string,
  operation: MaintenanceOperation,
): Promise<MaintenanceBlock | null> {
  // The Founder must retain access to the Control Tower to restore service.
  if (profile.role === "founder") return null;

  const portal = rolePortal[profile.role];
  if (!portal) {
    return {
      title: "Access temporarily restricted",
      message: "Your account role could not be validated for this service. Contact Academy support.",
      mode: "maintenance",
      endsAt: "",
      reason: "security",
    };
  }

  try {
    const db = createSupabaseAdminClient();
    const now = new Date();
    const { data, error } = await db
      .from("maintenance_windows")
      .select("title,description,scope,target_portals,target_services,mode,starts_at,ends_at")
      .in("status", ["scheduled", "active"])
      .lte("starts_at", now.toISOString())
      .gt("ends_at", now.toISOString())
      .order("starts_at", { ascending: true })
      .limit(100);

    // Fail closed. An unavailable control-plane must never silently grant access.
    if (error) throw error;

    for (const event of data ?? []) {
      const affected =
        event.scope === "platform" ||
        (event.scope === "portals" && (event.target_portals ?? []).includes(portal)) ||
        (event.scope === "services" && (event.target_services ?? []).includes(service));
      if (!affected) continue;

      const blocked =
        event.mode === "maintenance" ||
        (event.mode === "read_only" && operation !== "read") ||
        (event.mode === "limited" && operation === "critical_write");
      if (!blocked) continue;

      return {
        title: event.title,
        message: event.description || "This Academy service is temporarily restricted by scheduled maintenance.",
        mode: event.mode,
        endsAt: event.ends_at,
        reason: "maintenance",
      };
    }
    return null;
  } catch (error) {
    console.error("Maintenance guard failed closed:", error);
    return {
      title: "Security lock engaged",
      message: "The Academy access-control service is temporarily unavailable. This operation has been blocked to protect your account and Academy data.",
      mode: "maintenance",
      endsAt: "",
      reason: "security",
    };
  }
}

import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime = "nodejs";

async function context(institutionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(institutionId)) throw new Error("INSTITUTION_SELECTION_REQUIRED");
  const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
  const db = createSupabaseAdminClient();
  const { data: member, error } = await db.from("institution_members")
    .select("institution_id,member_role").eq("profile_id", profile.id)
    .eq("institution_id", institutionId).eq("status", "active").maybeSingle();
  if (error) throw error;
  if (!member) throw new Error("INSTITUTION_NOT_LINKED");
  return { profile, db, member };
}

export async function GET(request: Request) {
  try {
    const institutionId = new URL(request.url).searchParams.get("institutionId") || "";
    const { db, member } = await context(institutionId);
    const { data, error } = await db.from("institution_departments")
      .select("id,name,code,description,is_active,created_at")
      .eq("institution_id", member.institution_id).order("name");
    if (error) throw error;
    return NextResponse.json({ departments: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "FORBIDDEN" ? 403 : message === "INSTITUTION_SELECTION_REQUIRED" ? 400 : 403;
    return NextResponse.json({ error: message === "INSTITUTION_SELECTION_REQUIRED" ? "Select an institution workspace." : "Institution access could not be verified." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { institutionId?: string; name?: string; code?: string; description?: string };
    const { profile, db, member } = await context(String(body.institutionId || ""));
    const maintenance = await getMaintenanceBlock(profile, "institution_management", "critical_write");
    if (maintenance) return NextResponse.json({ error: maintenance.message, maintenance }, { status: 503 });
    if (!["owner", "admin"].includes(member.member_role)) {
      return NextResponse.json({ error: "Only institution owners and administrators can create departments." }, { status: 403 });
    }
    const name = String(body.name ?? "").trim();
    const code = String(body.code ?? "").trim().toUpperCase();
    const description = String(body.description ?? "").trim();
    if (name.length < 2 || name.length > 100 || code.length > 24 || description.length > 500) {
      return NextResponse.json({ error: "Enter a department name and valid optional code and description." }, { status: 400 });
    }
    const { data, error } = await db.from("institution_departments").insert({
      institution_id: member.institution_id, name, code: code || null, description, created_by: profile.id,
    }).select("id,name,code,description,is_active,created_at").single();
    if (error) throw error;
    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: "institution_department_created",
      resource_type: "institution_departments", resource_id: data.id,
      metadata: { institution_id: member.institution_id, name, code },
    });
    if (auditError) throw auditError;
    return NextResponse.json({ department: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create department";
    const status = message === "FORBIDDEN" ? 403 : message === "INSTITUTION_SELECTION_REQUIRED" ? 400 : 401;
    return NextResponse.json({ error: message === "INSTITUTION_SELECTION_REQUIRED" ? "Select an institution workspace." : message }, { status });
  }
}

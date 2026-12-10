import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { requireInstitutionPermission } from "@/lib/institution/permissions";
export const runtime = "nodejs";
const UUID = /^[0-9a-f-]{36}$/i;
function responseError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "INSTITUTION_SELECTION_REQUIRED") return { status: 400, error: "Select an institution workspace." };
  if (["INSTITUTION_ACCESS_DENIED", "INSTITUTION_PERMISSION_DENIED", "FORBIDDEN"].includes(message)) return { status: 403, error: "You do not have permission to access this institution resource." };
  if (message === "UNAUTHENTICATED") return { status: 401, error: "Sign in to access institution departments." };
  return { status: 500, error: "The institution department service is unavailable." };
}
export async function GET(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
    const institutionId = new URL(request.url).searchParams.get("institutionId") || "";
    const { db, membership } = await requireInstitutionPermission(profile.id, institutionId, "departments.read");
    let query = db.from("institution_departments")
      .select("id,name,code,description,is_active,created_at,updated_at")
      .eq("institution_id", institutionId);
    if (membership.member_role === "department_manager") {
      if (!membership.department_id) return NextResponse.json({ departments: [] });
      query = query.eq("id", membership.department_id);
    }
    const { data, error } = await query.order("name");
    if (error) throw error;
    return NextResponse.json({ departments: data ?? [] });
  } catch (error) { const result = responseError(error); return NextResponse.json({ error: result.error }, { status: result.status }); }
}
export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
    const body = await request.json() as { institutionId?: string; name?: string; code?: string; description?: string };
    const institutionId = String(body.institutionId || "");
    const { db } = await requireInstitutionPermission(profile.id, institutionId, "departments.manage");
    const maintenance = await getMaintenanceBlock(profile, "institution_management", "critical_write");
    if (maintenance) return NextResponse.json({ error: maintenance.message, maintenance }, { status: 503 });
    const name = String(body.name ?? "").trim();
    const code = String(body.code ?? "").trim().toUpperCase();
    const description = String(body.description ?? "").trim();
    if (name.length < 2 || name.length > 100 || code.length > 24 || description.length > 500)
      return NextResponse.json({ error: "Enter a department name and valid optional code and description." }, { status: 400 });
    const { data, error } = await db.from("institution_departments").insert({
      institution_id: institutionId, name, code: code || null, description, created_by: profile.id,
    }).select("id,name,code,description,is_active,created_at,updated_at").single();
    if (error) throw error;
    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: "institution_department_created",
      resource_type: "institution_departments", resource_id: data.id,
      metadata: { institution_id: institutionId, name, code },
    });
    if (auditError) console.error("Department creation audit event failed:", auditError.message);
    return NextResponse.json({ department: data }, { status: 201 });
  } catch (error) { const result = responseError(error); return NextResponse.json({ error: result.error }, { status: result.status }); }
}
export async function PATCH(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
    const body = await request.json() as { institutionId?: string; departmentId?: string; name?: string; code?: string; description?: string; isActive?: boolean };
    const institutionId = String(body.institutionId || "");
    const departmentId = String(body.departmentId || "");
    if (!UUID.test(departmentId)) return NextResponse.json({ error: "Select a valid department." }, { status: 400 });
    const { db } = await requireInstitutionPermission(profile.id, institutionId, "departments.manage");
    const maintenance = await getMaintenanceBlock(profile, "institution_management", "critical_write");
    if (maintenance) return NextResponse.json({ error: maintenance.message, maintenance }, { status: 503 });
    const patch: Record<string, string | boolean | null> = {};
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (name.length < 2 || name.length > 100) return NextResponse.json({ error: "Department name must be 2–100 characters." }, { status: 400 });
      patch.name = name;
    }
    if (body.code !== undefined) {
      const code = String(body.code).trim().toUpperCase();
      if (code.length > 24) return NextResponse.json({ error: "Department code must be 24 characters or fewer." }, { status: 400 });
      patch.code = code || null;
    }
    if (body.description !== undefined) {
      const description = String(body.description).trim();
      if (description.length > 500) return NextResponse.json({ error: "Department description must be 500 characters or fewer." }, { status: 400 });
      patch.description = description;
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") return NextResponse.json({ error: "Department active status must be true or false." }, { status: 400 });
      patch.is_active = body.isActive;
    }
    if (!Object.keys(patch).length) return NextResponse.json({ error: "No department changes were supplied." }, { status: 400 });
    patch.updated_at = new Date().toISOString();
    const { data, error } = await db.from("institution_departments").update(patch)
      .eq("id", departmentId).eq("institution_id", institutionId)
      .select("id,name,code,description,is_active,created_at,updated_at").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Department not found in this institution." }, { status: 404 });
    const { error: auditError } = await db.from("audit_logs").insert({
      actor_profile_id: profile.id, action: body.isActive === false ? "institution_department_deactivated" : body.isActive === true ? "institution_department_reactivated" : "institution_department_updated",
      resource_type: "institution_departments", resource_id: data.id,
      metadata: { institution_id: institutionId, changes: patch },
    });
    if (auditError) console.error("Department update audit event failed:", auditError.message);
    return NextResponse.json({ department: data });
  } catch (error) { const result = responseError(error); return NextResponse.json({ error: result.error }, { status: result.status }); }
}

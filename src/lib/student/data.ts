import "server-only";
import { requireAcademyRole } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export async function getStudentData(){const auth=await requireAcademyRole(["student"]);return {...auth,db:createSupabaseAdminClient()};}
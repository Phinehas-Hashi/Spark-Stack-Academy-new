import "server-only";
import { requireAcademyRole } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export async function getAdminData(){const auth=await requireAcademyRole(["admin"],"/admin-login");return {...auth,db:createSupabaseAdminClient()};}

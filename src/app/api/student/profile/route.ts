import { NextResponse } from "next/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { updateFirebaseUserDisplayName } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime="nodejs";
export async function POST(request:Request){const form=await request.formData();const fullName=String(form.get("fullName")||"").trim();const back=new URL("/student/profile",request.url);if(fullName.length<2||fullName.length>100){back.searchParams.set("error","invalid-name");return NextResponse.redirect(back,303);}try{const {profile,identity}=await requireAcademyUser(["student"]);const maintenance=await getMaintenanceBlock(profile,"profile_management","write");if(maintenance){back.searchParams.set("maintenance","1");return NextResponse.redirect(back,303)}await updateFirebaseUserDisplayName(identity.uid,fullName);const db=createSupabaseAdminClient();const {error}=await db.from("profiles").update({full_name:fullName,updated_at:new Date().toISOString()}).eq("id",profile.id);if(error)back.searchParams.set("error","save-failed");else back.searchParams.set("updated","1");return NextResponse.redirect(back,303);}catch{return NextResponse.redirect(new URL("/login",request.url),303);}}

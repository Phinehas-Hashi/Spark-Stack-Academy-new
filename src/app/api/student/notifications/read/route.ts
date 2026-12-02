import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime="nodejs";
export async function POST(request:Request){const form=await request.formData();const notificationId=String(form.get("notificationId")||"");const back=new URL("/student/notifications",request.url);try{const {profile}=await requireAcademyUser(["student"]);const db=createSupabaseAdminClient();await db.from("notifications").update({read_at:new Date().toISOString()}).eq("id",notificationId).eq("recipient_id",profile.id);return NextResponse.redirect(back,303);}catch{return NextResponse.redirect(new URL("/login",request.url),303);}}

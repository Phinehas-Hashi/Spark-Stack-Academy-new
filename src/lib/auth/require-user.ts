import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyFirebaseSessionCookie } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export async function requireAcademyUser(allowedRoles?:string[]){const session=(await cookies()).get("__session")?.value;if(!session)throw new Error("UNAUTHENTICATED");const identity=await verifyFirebaseSessionCookie(session);const db=createSupabaseAdminClient();const {data,error}=await db.from("profiles").select("id,firebase_uid,email,full_name,role,account_status,avatar_url").eq("firebase_uid",identity.uid).maybeSingle();if(error||!data||data.account_status!=="active")throw new Error("ACCOUNT_NOT_ACTIVE");if(allowedRoles&&!allowedRoles.includes(data.role))throw new Error("FORBIDDEN");return {identity,profile:data}}
export async function requireAcademyRole(roles:string[],loginPath="/login"){try{return await requireAcademyUser(roles)}catch{redirect(loginPath)}}

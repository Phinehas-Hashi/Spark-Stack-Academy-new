import "server-only";
import { cookies } from "next/headers";
import { verifyFirebaseIdToken } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export async function requireAcademyUser(allowedRoles?:string[]){const token=(await cookies()).get("__session")?.value;if(!token)throw new Error("UNAUTHENTICATED");const identity=await verifyFirebaseIdToken(token);const db=createSupabaseAdminClient();const {data,error}=await db.from("profiles").select("id,firebase_uid,email,full_name,role,account_status").eq("firebase_uid",identity.uid).maybeSingle();if(error||!data||data.account_status!=="active")throw new Error("ACCOUNT_NOT_ACTIVE");if(allowedRoles&&!allowedRoles.includes(data.role))throw new Error("FORBIDDEN");return {identity,profile:data}}

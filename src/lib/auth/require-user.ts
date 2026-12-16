import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyFirebaseSessionCookie } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

class AcademySessionServiceError extends Error {
  constructor() {
    super("The Academy could not verify the session because an authentication service is temporarily unavailable.");
    this.name = "AcademySessionServiceError";
  }
}

const INVALID_SESSION_CODES = new Set([
  "auth/session-cookie-expired",
  "auth/session-cookie-revoked",
  "auth/invalid-session-cookie",
  "auth/user-disabled",
  "auth/user-not-found",
]);

export async function requireAcademyUser(allowedRoles?: string[]) {
  const session = (await cookies()).get("__session")?.value;
  if (!session) throw new Error("UNAUTHENTICATED");

  let identity: Awaited<ReturnType<typeof verifyFirebaseSessionCookie>>;
  try {
    identity = await verifyFirebaseSessionCookie(session);
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code && INVALID_SESSION_CODES.has(code)) throw new Error("UNAUTHENTICATED");
    throw new AcademySessionServiceError();
  }

  if (identity.email_verified !== true) throw new Error("EMAIL_NOT_VERIFIED");

  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("profiles")
    .select("id,firebase_uid,email,full_name,role,account_status,avatar_url")
    .eq("firebase_uid", identity.uid)
    .maybeSingle();

  if (error) throw new AcademySessionServiceError();
  if (!data || data.account_status !== "active") throw new Error("ACCOUNT_NOT_ACTIVE");
  if (allowedRoles && !allowedRoles.includes(data.role)) throw new Error("FORBIDDEN");

  return { identity, profile: data };
}

export async function requireAcademyRole(roles: string[], loginPath = "/login") {
  try {
    return await requireAcademyUser(roles);
  } catch (error) {
    if (error instanceof AcademySessionServiceError) redirect("/session-check");
    if (error instanceof Error && error.message === "EMAIL_NOT_VERIFIED") redirect("/verify-email?reason=required");
    if (error instanceof Error && error.message === "ACCOUNT_NOT_ACTIVE") redirect("/account-access?reason=inactive");
    if (error instanceof Error && error.message === "FORBIDDEN") redirect("/account-access?reason=role");
    redirect(loginPath);
  }
}

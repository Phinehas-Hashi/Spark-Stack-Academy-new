import "server-only";
import { createHmac } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

function createKeyHash(email: string, ipAddress: string) {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Server authentication storage is not configured.");
  return createHmac("sha256", secret)
    .update(`${email.trim().toLowerCase()}\n${ipAddress}`)
    .digest("hex");
}

export function getLoginAttemptKey(email: string, ipAddress: string) {
  return createKeyHash(email, ipAddress);
}

export async function checkLoginAttemptLock(keyHash: string) {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("check_auth_login_lock", { p_key_hash: keyHash });
  if (error) throw error;
  const result = data as { allowed?: boolean; retry_after_seconds?: number } | null;
  return {
    allowed: result?.allowed === true,
    retryAfterSeconds: Number.isFinite(result?.retry_after_seconds) ? Math.max(0, Number(result?.retry_after_seconds)) : 0,
  };
}

export async function recordLoginFailure(keyHash: string, maxAttempts: number, lockoutMinutes: number) {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("record_auth_login_failure", {
    p_key_hash: keyHash,
    p_max_attempts: maxAttempts,
    p_lockout_seconds: lockoutMinutes * 60,
  });
  if (error) throw error;
  const result = data as { status?: string; retry_after_seconds?: number } | null;
  if (!result || !["recorded", "locked"].includes(result.status ?? "")) {
    throw new Error("Login attempt could not be recorded.");
  }
  return {
    locked: result.status === "locked",
    retryAfterSeconds: Number.isFinite(result.retry_after_seconds) ? Math.max(0, Number(result.retry_after_seconds)) : 0,
  };
}

export async function clearLoginFailures(keyHash: string) {
  const db = createSupabaseAdminClient();
  const { error } = await db.rpc("clear_auth_login_attempts", { p_key_hash: keyHash });
  if (error) throw error;
}

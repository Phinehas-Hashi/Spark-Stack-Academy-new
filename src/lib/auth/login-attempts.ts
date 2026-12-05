import "server-only";
import { createHmac, randomUUID } from "node:crypto";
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

export async function reserveLoginAttempt(keyHash: string, maxAttempts: number, lockoutMinutes: number) {
  const db = createSupabaseAdminClient();
  const attemptId = randomUUID();
  const { data, error } = await db.rpc("reserve_auth_login_attempt", {
    p_key_hash: keyHash,
    p_max_attempts: maxAttempts,
    p_lockout_seconds: lockoutMinutes * 60,
    p_attempt_id: attemptId,
  });
  if (error) throw error;
  const result = data as { status?: string; retry_after_seconds?: number } | null;
  if (!result || !["reserved", "locked"].includes(result.status ?? "")) {
    throw new Error("Login attempt could not be reserved.");
  }
  return {
    allowed: result.status === "reserved",
    attemptId,
    retryAfterSeconds: Number.isFinite(result.retry_after_seconds) ? Math.max(0, Number(result.retry_after_seconds)) : 0,
  };
}

export async function finalizeLoginAttempt(
  attemptId: string,
  outcome: "success" | "failure" | "release",
  maxAttempts: number,
  lockoutMinutes: number,
) {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("finalize_auth_login_attempt", {
    p_attempt_id: attemptId,
    p_outcome: outcome,
    p_max_attempts: maxAttempts,
    p_lockout_seconds: lockoutMinutes * 60,
  });
  if (error) throw error;
  const result = data as { status?: string; retry_after_seconds?: number } | null;
  if (!result || !["cleared", "recorded", "locked", "reservation_missing"].includes(result.status ?? "")) {
    throw new Error("Login attempt could not be finalized.");
  }
  return {
    status: result.status,
    locked: result.status === "locked",
    retryAfterSeconds: Number.isFinite(result.retry_after_seconds) ? Math.max(0, Number(result.retry_after_seconds)) : 0,
  };
}

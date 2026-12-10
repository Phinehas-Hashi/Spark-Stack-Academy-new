import { NextRequest, NextResponse } from "next/server";
import { verifyFirebaseIdToken } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getFounderPortalSetting } from "@/lib/founder/portal-settings";
import { getLoginAttemptKey, reserveLoginAttempt, finalizeLoginAttempt } from "@/lib/auth/login-attempts";

export const runtime = "nodejs";

const MAX_REGISTRATION_BYTES = 16_384;

async function readBoundedBody(request: Request, limit: number): Promise<Uint8Array> {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new RangeError("Request body exceeds limit");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function requestIp(request: NextRequest) {
  // Vercel sets x-real-ip at the edge. Do not trust the client-controlled
  // first entry of x-forwarded-for as a rate-limit identity.
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== request.nextUrl.origin) {
        return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
    }
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_REGISTRATION_BYTES) {
    return NextResponse.json({ error: "Registration request is too large." }, { status: 413 });
  }

  let body: { idToken?: string; fullName?: string; role?: string; expertise?: string | null; country?: string; region?: string; acceptedTerms?: boolean; acceptedPrivacy?: boolean };
  try {
    const bytes = await readBoundedBody(request, MAX_REGISTRATION_BYTES);
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid registration request." }, { status: 400 });
    }
    body = parsed as typeof body;
  } catch (error) {
    if (error instanceof RangeError) {
      return NextResponse.json({ error: "Registration request is too large." }, { status: 413 });
    }
    return NextResponse.json({ error: "Invalid registration request." }, { status: 400 });
  }
  if (!body.idToken || typeof body.fullName !== "string") return NextResponse.json({ error: "Missing registration details." }, { status: 400 });

  const fullName = body.fullName.trim().replace(/\s+/g, " ");
  const role = body.role;
  const country = typeof body.country === "string" ? body.country.trim() : "";
  const region = typeof body.region === "string" ? body.region.trim().replace(/\s+/g, " ") : "";
  const expertise = typeof body.expertise === "string" ? body.expertise.trim().replace(/\s+/g, " ") : "";
  if (fullName.length < 2 || fullName.length > 100) return NextResponse.json({ error: "Enter a valid full name." }, { status: 400 });
  if (role !== "student" && role !== "instructor" && role !== "institution_owner") return NextResponse.json({ error: "Choose Student, Instructor or Institution Owner." }, { status: 400 });
  if (!country || country.length > 80 || region.length < 2 || region.length > 100) return NextResponse.json({ error: "A valid country and region are required." }, { status: 400 });
  if (role === "instructor" && (expertise.length < 2 || expertise.length > 120)) return NextResponse.json({ error: "Instructor area of expertise is required." }, { status: 400 });
  if (body.acceptedTerms !== true || body.acceptedPrivacy !== true) return NextResponse.json({ error: "You must accept the Terms and Conditions and Privacy Policy." }, { status: 400 });

  let attemptId: string | null = null;
  try {
    const ip = requestIp(request);
    const key = getLoginAttemptKey("registration", ip);
    const reservation = await reserveLoginAttempt(key, 8, 15);
    if (!reservation.allowed) {
      return NextResponse.json({ error: "Too many registration attempts. Please try again later." }, {
        status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds) },
      });
    }
    attemptId = reservation.attemptId;

    const identity = await verifyFirebaseIdToken(body.idToken);
    const email = identity.email?.trim().toLowerCase();
    if (role === "institution_owner" && identity.email_verified !== true) return NextResponse.json({ error: "Verify your email address before creating an institution owner profile." }, { status: 403 });
    if (!email) return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });

    const db = createSupabaseAdminClient();
    const { data: existing, error: lookupError } = await db.from("profiles")
      .select("id,role,account_status").eq("firebase_uid", identity.uid).maybeSingle();
    if (lookupError) return NextResponse.json({ error: "We could not verify your Academy profile. Please try again." }, { status: 503 });
    if (existing) {
      if (existing.role !== role) return NextResponse.json({ error: "An Academy profile already exists with a different account type. Please sign in instead." }, { status: 409 });
      if (existing.account_status !== "active") return NextResponse.json({ error: existing.role === "instructor" && existing.account_status === "pending" ? "Your instructor application is awaiting Academy review." : "This Academy account is not active. Contact support." }, { status: 403 });
      await finalizeLoginAttempt(attemptId, "success", 8, 15);
      attemptId = null;
      return NextResponse.json({ ok: true, role: existing.role, accountStatus: existing.account_status, recovered: true }, { status: 200 });
    }

    const setting = role === "student" ? "studentRegistrationEnabled" : role === "instructor" ? "instructorApplicationsEnabled" : "institutionApplicationsEnabled";
    try {
      if (!(await getFounderPortalSetting(setting))) {
        return NextResponse.json({ error: role === "student" ? "Student registration is temporarily closed." : role === "instructor" ? "Instructor applications are temporarily closed." : "Institution applications are temporarily closed." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Registration is temporarily unavailable. Please try again." }, { status: 503 });
    }

    const accountStatus = role === "instructor" ? "pending" : "active";
    const { error: insertError } = await db.from("profiles").insert({
      firebase_uid: identity.uid, email, full_name: fullName, role, account_status: accountStatus,
      country, region, instructor_expertise: role === "instructor" ? expertise : null,
      location_locked_at: new Date().toISOString(), terms_accepted_at: new Date().toISOString(),
      privacy_accepted_at: new Date().toISOString(),
    });
    if (insertError) return NextResponse.json({ error: "Your Academy profile could not be created. Please try again." }, { status: 503 });
    await finalizeLoginAttempt(attemptId, "success", 8, 15);
    attemptId = null;
    return NextResponse.json({ ok: true, role, accountStatus }, { status: 201 });
  } catch (error) {
    console.error("Registration request failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "The registration service is temporarily unavailable. Your Firebase account may already exist; retry registration or sign in." }, { status: 503 });
  } finally {
    if (attemptId) {
      try { await finalizeLoginAttempt(attemptId, "failure", 8, 15); }
      catch (error) { console.error("Registration rate-limit finalization failed:", error instanceof Error ? error.message : "Unknown error"); }
    }
  }
}

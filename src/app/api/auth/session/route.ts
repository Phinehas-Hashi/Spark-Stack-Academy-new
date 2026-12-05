import { NextRequest, NextResponse } from "next/server";
import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  createFirebaseSessionCookie,
  revokeFirebaseSession,
  verifyFirebaseIdToken,
} from "@/lib/firebase/admin";
import { getFounderSecuritySettings } from "@/lib/founder/security-settings";

function csrfMatches(request: NextRequest) {
  const cookie = request.cookies.get("ssa_csrf")?.value;
  const header = request.headers.get("x-csrf-token");
  if (!cookie || !header) return false;
  const a = Buffer.from(cookie);
  const b = Buffer.from(header);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET() {
  const csrf = randomBytes(32).toString("hex");
  const response = NextResponse.json({ csrfToken: csrf });
  response.cookies.set("ssa_csrf", csrf, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 600,
  });
  return response;
}

export async function POST(request: NextRequest) {
  if (!csrfMatches(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  try {
    const body = await request.json() as { idToken?: string };
    if (!body.idToken) {
      return NextResponse.json({ error: "Missing identity token." }, { status: 400 });
    }
    const identity = await verifyFirebaseIdToken(body.idToken);
    let security: Awaited<ReturnType<typeof getFounderSecuritySettings>>;
    try {
      security = await getFounderSecuritySettings();
    } catch (error) {
      console.error("Founder security policy lookup failed:", error instanceof Error ? error.message : "Unknown error");
      return NextResponse.json({ error: "Secure sign-in is temporarily unavailable. Please try again." }, { status: 503 });
    }
    if (security.requireVerifiedEmail && identity.email_verified !== true) {
      return NextResponse.json({ error: "Verify your email address before signing in to the Academy." }, { status: 403 });
    }

    const sessionMaxAge = security.sessionHours * 60 * 60 * 1000;
    const session = await createFirebaseSessionCookie(body.idToken, sessionMaxAge);
    const response = NextResponse.json({ ok: true, expiresInHours: security.sessionHours });
    response.cookies.set("__session", session, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: sessionMaxAge / 1000,
    });
    response.cookies.set("ssa_csrf", "", { path: "/", maxAge: 0 });
    return response;
  } catch {
    return NextResponse.json({ error: "Unable to establish a secure session." }, { status: 401 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!csrfMatches(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const session = request.cookies.get("__session")?.value;
  if (!session) {
    const response = NextResponse.json({ ok: true });
    response.cookies.set("__session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
    response.cookies.set("ssa_csrf", "", { path: "/", maxAge: 0 });
    return response;
  }

  try {
    await revokeFirebaseSession(session);
    const response = NextResponse.json({ ok: true });
    response.cookies.set("__session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
    response.cookies.set("ssa_csrf", "", { path: "/", maxAge: 0 });
    return response;
  } catch (error) {
    console.error("Firebase session revocation failed:", error);
    return NextResponse.json(
      { error: "The Academy could not confirm session revocation. Please retry sign-out." },
      { status: 503 },
    );
  }
}

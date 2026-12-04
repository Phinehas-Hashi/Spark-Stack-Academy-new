import { NextRequest, NextResponse } from "next/server";
import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  createFirebaseSessionCookie,
  revokeFirebaseSession,
  verifyFirebaseIdToken,
} from "@/lib/firebase/admin";

const SESSION_MAX_AGE = 5 * 24 * 60 * 60 * 1000;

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
    await verifyFirebaseIdToken(body.idToken);
    const session = await createFirebaseSessionCookie(body.idToken, SESSION_MAX_AGE);
    const response = NextResponse.json({ ok: true });
    response.cookies.set("__session", session, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE / 1000,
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
    // Revokes Firebase refresh tokens, invalidating all session cookies for this account.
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

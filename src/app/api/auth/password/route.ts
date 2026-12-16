import { NextRequest, NextResponse } from "next/server";
import {
  finalizeLoginAttempt,
  getLoginAttemptKey,
  reserveLoginAttempt,
} from "@/lib/auth/login-attempts";
import { getFounderSecuritySettings } from "@/lib/founder/security-settings";
import { createFirebaseCustomToken, verifyFirebaseIdToken } from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FirebasePasswordResponse = {
  idToken?: string;
  email?: string;
  error?: { message?: string };
};

function getClientIp(request: NextRequest) {
  return request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unavailable";
}

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === request.nextUrl.origin);
}

function retryResponse(seconds: number) {
  const retryAfter = Math.max(1, Math.ceil(seconds));
  return NextResponse.json(
    { error: "Too many unsuccessful sign-in attempts. Please wait before trying again." },
    { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length > 4096) {
    return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Secure sign-in is temporarily unavailable." }, { status: 503 });
  }

  try {
    const settings = await getFounderSecuritySettings();
    const keyHash = getLoginAttemptKey(email, getClientIp(request));
    const reservation = await reserveLoginAttempt(keyHash, settings.maxLoginAttempts, settings.lockoutMinutes);
    if (!reservation.allowed) return retryResponse(reservation.retryAfterSeconds);

    const finalize = (outcome: "success" | "failure" | "release") =>
      finalizeLoginAttempt(reservation.attemptId, outcome, settings.maxLoginAttempts, settings.lockoutMinutes);

    let firebaseResponse: Response;
    try {
      firebaseResponse = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
          cache: "no-store",
        },
      );
    } catch {
      await finalize("release");
      return NextResponse.json({ error: "Sign-in service is temporarily unavailable. Please try again." }, { status: 503 });
    }

    const result = await firebaseResponse.json().catch(() => ({})) as FirebasePasswordResponse;
    if (!firebaseResponse.ok || !result.idToken) {
      const code = result.error?.message ?? "";
      if (["INVALID_PASSWORD", "EMAIL_NOT_FOUND", "INVALID_LOGIN_CREDENTIALS", "INVALID_EMAIL"].includes(code)) {
        const finalState = await finalize("failure");
        if (finalState.locked) return retryResponse(finalState.retryAfterSeconds);
        return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401, headers: { "Cache-Control": "no-store" } });
      }
      await finalize("release");
      if (code === "USER_DISABLED") {
        return NextResponse.json({ error: "This account has been disabled. Contact Academy support." }, { status: 403 });
      }
      if (code === "TOO_MANY_ATTEMPTS_TRY_LATER") return retryResponse(settings.lockoutMinutes * 60);
      console.error("Firebase password sign-in rejected:", code || "Unknown provider response");
      return NextResponse.json({ error: "Sign-in service is temporarily unavailable. Please try again." }, { status: 503 });
    }

    // signInWithPassword does not return emailVerified. Verify the ID token
    // with Firebase Admin and use its trusted email_verified claim instead.
    let identity: Awaited<ReturnType<typeof verifyFirebaseIdToken>>;
    try {
      identity = await verifyFirebaseIdToken(result.idToken);
    } catch (error) {
      await finalize("release");
      throw error;
    }

    if (identity.email_verified !== true) {
      let verificationResponse: Response;
      try {
        verificationResponse = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ requestType: "VERIFY_EMAIL", idToken: result.idToken, continueUrl: `${request.nextUrl.origin}/verify-email`, canHandleCodeInApp: false }),
            cache: "no-store",
          },
        );
      } catch {
        await finalize("release");
        return NextResponse.json({ error: "Verify your email before signing in. We could not send a new verification email; try again shortly." }, { status: 403 });
      }

      await finalize("release");
      if (!verificationResponse.ok) {
        return NextResponse.json({ error: "Verify your email before signing in. We could not send a new verification email; try again shortly." }, { status: 403 });
      }
      return NextResponse.json(
        { emailVerificationRequired: true, email: result.email ?? email },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    let customToken: string;
    try {
      customToken = await createFirebaseCustomToken(identity.uid);
    } catch (error) {
      await finalize("release");
      throw error;
    }

    await finalize("success");
    return NextResponse.json(
      { customToken, email: result.email ?? email },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Academy password sign-in gateway failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Secure sign-in is temporarily unavailable. Please try again." }, { status: 503 });
  }
}

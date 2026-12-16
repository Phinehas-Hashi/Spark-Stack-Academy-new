"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { onAuthStateChanged, reload, sendEmailVerification, signOut, type User } from "firebase/auth";
import { useRouter } from "next/navigation";
import { getFirebaseClient } from "@/lib/firebase/client";
import { SparkAuthShell } from "@/components/auth/SparkAuthShell";

function messageFor(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (code === "auth/too-many-requests") return "Too many email requests. Wait a few minutes before trying again.";
  if (code === "auth/network-request-failed") return "Network connection failed. Check your connection and try again.";
  if (code === "auth/unauthorized-continue-uri" || code === "auth/invalid-continue-uri") return "The verification return address is not authorised in Firebase settings. Contact Academy support.";
  return error instanceof Error ? error.message : "The request could not be completed. Please try again.";
}

export default function VerifyEmailPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const { auth } = getFirebaseClient();
    return onAuthStateChanged(auth, (current) => {
      setUser(current);
      setChecking(false);
      if (current?.emailVerified) setVerified(true);
    });
  }, []);

  async function refreshVerification() {
    const { auth } = getFirebaseClient();
    const current = auth.currentUser;
    if (!current) {
      setError("Your sign-in session is no longer available. Sign in after verifying your email.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      await reload(current);
      if (!current.emailVerified) {
        setNotice("Firebase has not confirmed verification yet. Open the latest verification email, then check again.");
        return;
      }
      setVerified(true);
      const idToken = await current.getIdToken(true);
      const csrfResponse = await fetch("/api/auth/session", { method: "GET", credentials: "same-origin", cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Could not initialise a secure sign-in.");
      const { csrfToken } = await csrfResponse.json() as { csrfToken: string };
      const sessionResponse = await fetch("/api/auth/session", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ idToken }),
      });
      if (!sessionResponse.ok) {
        const result = await sessionResponse.json().catch(() => ({})) as { error?: string };
        throw new Error(result.error ?? "Your email is verified, but the Academy session could not be started. Sign in again.");
      }
      const pendingInstructor = new URLSearchParams(window.location.search).get("pending") === "instructor";
      if (pendingInstructor) {
        router.replace("/instructor-pending");
        router.refresh();
        return;
      }
      const destinationResponse = await fetch("/api/auth/destination", { credentials: "same-origin", cache: "no-store" });
      const destination = await destinationResponse.json() as { redirectTo?: string; error?: string };
      if (!destinationResponse.ok || !destination.redirectTo) throw new Error(destination.error ?? "Your account does not have an active workspace.");
      router.replace(destination.redirectTo);
      router.refresh();
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    const { auth } = getFirebaseClient();
    const current = auth.currentUser;
    if (!current) {
      setError("Sign in with your account first, then request another verification email.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      await sendEmailVerification(current, { url: `${window.location.origin}/verify-email${new URLSearchParams(window.location.search).get("pending") === "instructor" ? "?pending=instructor" : ""}`, handleCodeInApp: false });
      setNotice(`Firebase accepted a new verification email request for ${current.email ?? "your account"}. Check your inbox and spam folder.`);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusy(false);
    }
  }

  async function leaveAccount() {
    const { auth } = getFirebaseClient();
    await signOut(auth);
    router.replace("/login");
  }

  return <SparkAuthShell mode="login">
    <div className="mx-auto flex min-h-[70vh] w-full max-w-xl items-center px-4 py-10">
      <section className="w-full rounded-3xl border border-[#e8dfcc] bg-white p-6 shadow-[0_24px_80px_rgba(31,27,20,.08)] sm:p-9">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f7f1e4] text-3xl text-[#987638]" aria-hidden="true">✉</div>
        <p className="mt-6 text-center text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">Spark Stack Academy · Account security</p>
        <h1 className="mt-3 text-center text-3xl font-semibold tracking-tight text-[#191919]">Verify your email address</h1>
        <p className="mt-3 text-center text-sm leading-6 text-[#77736b]">Your account has been created. Verify your email address before accessing your Academy dashboard or workspace.</p>
        {checking ? <p className="mt-8 text-center text-sm text-[#77736b]">Checking your sign-in…</p> : <>
          <div className="mt-7 rounded-2xl border border-[#eee7d8] bg-[#fbf9f4] p-4">
            <p className="text-sm font-semibold text-[#28251f]">What to do next</p>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-[#6f695f]">
              <li>Open the inbox for your registered email address.</li>
              <li>Find the Spark Stack Academy verification email. Check spam or junk if needed.</li>
              <li>Open the email and select its verification link.</li>
              <li>Return to this page and select Check verification.</li>
            </ol>
          </div>
          {user?.email && <p className="mt-4 text-center text-sm text-[#5f594f]">Verification email address: <strong className="break-all">{user.email}</strong></p>}
          {verified && <p role="status" className="mt-4 rounded-xl border border-[#d8e5d4] bg-[#f3f8f1] p-3 text-sm text-[#45623e]">Your email is verified. Preparing your Academy workspace…</p>}
          {notice && <p role="status" className="mt-4 rounded-xl border border-[#d8e5d4] bg-[#f3f8f1] p-3 text-sm leading-5 text-[#45623e]">{notice}</p>}
          {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-5 text-red-700">{error}</p>}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button type="button" disabled={busy || !user} onClick={refreshVerification} className="ssa-button min-h-12 w-full disabled:cursor-not-allowed disabled:opacity-60">{busy ? "Checking…" : "Check verification"}</button>
            <button type="button" disabled={busy || !user} onClick={resendVerification} className="min-h-12 w-full rounded-xl border border-[#c9a45c] px-4 text-sm font-bold text-[#8a6b34] hover:bg-[#fbf8f1] disabled:cursor-not-allowed disabled:opacity-60">Resend email</button>
          </div>
          {!user && <p className="mt-5 text-center text-sm text-[#77736b]">Already verified on another device? <Link href="/login" className="font-bold text-[#987638] underline">Sign in to continue</Link>.</p>}
          <div className="mt-6 border-t border-[#eee8dc] pt-5 text-center">
            <button type="button" disabled={busy} onClick={leaveAccount} className="text-xs font-semibold text-[#77736b] underline underline-offset-4 disabled:opacity-60">Sign out</button>
          </div>
        </>}
      </section>
    </div>
  </SparkAuthShell>;
}

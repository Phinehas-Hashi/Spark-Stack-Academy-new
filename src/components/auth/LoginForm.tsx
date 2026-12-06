"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  GoogleAuthProvider,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCustomToken,
  signInWithPopup,
  type User,
} from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";
import { SparkAuthTransition } from "@/components/auth/SparkAuthShell";

function authErrorMessage(error: unknown) {
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "No account was found for this email. Create an account first.",
    "auth/user-disabled": "This account has been disabled. Contact Academy support.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
    "auth/network-request-failed": "Network connection failed. Check your connection and try again.",
    "auth/unauthorized-domain": "This website domain is not authorised in Firebase Authentication.",
    "auth/operation-not-allowed": "This sign-in method is not enabled.",
    "auth/popup-closed-by-user": "Google sign-in was cancelled.",
    "auth/invalid-email": "Enter a valid email address.",
  };
  return (code && messages[code]) || (error instanceof Error ? error.message : "Sign-in failed. Please try again.");
}

export function LoginForm({ privateAccess = false }: { privateAccess?: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [verificationPending, setVerificationPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [transitionStep, setTransitionStep] = useState<"verified" | "workspace" | null>(null);
  const router = useRouter();

  async function completeLogin(token: string, user?: User) {
    setVerificationPending(false);
    if (privateAccess) {
      const bootstrap = await fetch("/api/auth/bootstrap-founder", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: token }),
      });
      if (!bootstrap.ok) {
        const result = await bootstrap.json().catch(() => ({}));
        throw new Error(result.error ?? "Founder access could not be verified.");
      }
    }
    const csrfResponse = await fetch("/api/auth/session", { method: "GET", credentials: "same-origin" });
    if (!csrfResponse.ok) throw new Error("Could not initialise a secure sign-in.");
    const { csrfToken } = await csrfResponse.json() as { csrfToken: string };
    const sessionResponse = await fetch("/api/auth/session", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      body: JSON.stringify({ idToken: token }),
    });
    if (!sessionResponse.ok) {
      const result = await sessionResponse.json().catch(() => ({})) as { error?: string };
      if (sessionResponse.status === 403 && result.error === "Verify your email address before signing in to the Academy.") {
        if (!user) throw new Error(result.error ?? "Verify your email before signing in.");
        await sendEmailVerification(user);
        setVerificationPending(true);
        setNotice(`A verification email has been sent to ${user.email ?? "your account email"}. Open the link in that email, then return here and select “I’ve verified my email”.`);
        return;
      }
      throw new Error(result.error ?? "Identity verification failed. Please try again.");
    }
    setTransitionStep("verified");
    const destination = await fetch("/api/auth/destination?private=" + (privateAccess ? "1" : "0"), { credentials: "same-origin", cache: "no-store" });
    const result = await destination.json() as { redirectTo?: string; error?: string };
    if (!destination.ok || !result.redirectTo) throw new Error(result.error ?? "This account does not have access to the selected portal.");
    setTransitionStep("workspace");
    router.replace(result.redirectTo);
    router.refresh();
  }

  async function performEmailLogin() {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const result = await response.json() as { customToken?: string; email?: string; emailVerificationRequired?: boolean; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Sign-in failed. Please try again.");
      if (result.emailVerificationRequired) {
        setVerificationPending(true);
        setNotice(`A verification email has been sent to ${result.email ?? email}. Open the link, then return here and select “I’ve verified my email”.`);
        return;
      }
      if (!result.customToken) throw new Error("The sign-in service returned an incomplete response.");
      const { auth } = getFirebaseClient();
      const credential = await signInWithCustomToken(auth, result.customToken);
      await completeLogin(await credential.user.getIdToken(true), credential.user);
    } catch (cause) { setTransitionStep(null); setError(authErrorMessage(cause)); }
    finally { setBusy(false); }
  }

  async function handleEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await performEmailLogin();
  }

  async function handleGoogle() {
    setBusy(true); setError(""); setNotice("");
    try {
      const { auth } = getFirebaseClient();
      const credential = await signInWithPopup(auth, new GoogleAuthProvider());
      await completeLogin(await credential.user.getIdToken(true), credential.user);
    } catch (cause) { setTransitionStep(null); setError(authErrorMessage(cause)); }
    finally { setBusy(false); }
  }

  async function handleResendVerification() {
    const { auth } = getFirebaseClient();
    const user = auth.currentUser;
    if (!user) {
      await performEmailLogin();
      return;
    }
    setError(""); setNotice(""); setBusy(true);
    try {
      await sendEmailVerification(user);
      setVerificationPending(true);
      setNotice(`A new verification email has been sent to ${user.email ?? "your account email"}. Check your inbox and spam folder.`);
    } catch (cause) { setTransitionStep(null); setError(authErrorMessage(cause)); }
    finally { setBusy(false); }
  }

  async function handleVerificationCheck() {
    const { auth } = getFirebaseClient();
    const user = auth.currentUser;
    if (!user) {
      await performEmailLogin();
      return;
    }
    setError(""); setNotice(""); setBusy(true);
    try {
      await reload(user);
      if (!user.emailVerified) {
        setNotice("Firebase has not confirmed the verification yet. Open the latest email link, then try again.");
        return;
      }
      await completeLogin(await user.getIdToken(true), user);
    } catch (cause) { setTransitionStep(null); setError(authErrorMessage(cause)); }
    finally { setBusy(false); }
  }

  async function handlePasswordReset() {
    setError(""); setNotice("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Enter your account email above, then select the reset link.");
      return;
    }
    setBusy(true);
    try {
      const { auth } = getFirebaseClient();
      await sendPasswordResetEmail(auth, normalizedEmail);
      setNotice("If an account exists for this email, Firebase has sent password-reset instructions. Check your inbox and spam folder.");
      setShowReset(false);
    } catch (cause) { setTransitionStep(null); setError(authErrorMessage(cause)); }
    finally { setBusy(false); }
  }

  const inputClass = "mt-2 h-13 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-[#d6b779] focus:bg-white/10 focus:ring-4 focus:ring-[#c9a45c]/10";

  return (
    <div className="mt-8 space-y-5">
      <form onSubmit={handleEmail} className="space-y-5">
        <label className="block text-xs font-bold tracking-wide text-[#49463f]">
          Email address
          <input type="email" required autoComplete="email" placeholder="you@example.com" value={email}
            onChange={e => setEmail(e.target.value)} className={inputClass} />
        </label>
        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="ssa-login-password" className="text-xs font-bold tracking-wide text-[#49463f]">Password</label>
            <button type="button" onClick={() => { setShowReset(v => !v); setError(""); setNotice(""); }}
              className="text-xs font-bold text-[#e1bd69] underline-offset-4 hover:underline">
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <input id="ssa-login-password" type={showPassword ? "text" : "password"} required autoComplete="current-password"
              placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)}
              className={inputClass + " pr-20"} />
            <button type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword} className="absolute right-3 top-1/2 mt-1 -translate-y-1/2 rounded-lg px-2 py-1.5 text-xs font-bold text-[#e1bd69] hover:bg-white/10">
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>
        {showReset && (
          <div className="rounded-2xl border border-[#e8dfcc] bg-[#fbf8f1] p-4">
            <p className="text-sm font-bold text-[#f7f2e8]">Reset your password</p>
            <p className="mt-1 text-xs leading-5 text-white/55">We’ll send a secure reset link to the email address above.</p>
            <button type="button" disabled={busy} onClick={handlePasswordReset}
              className="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg bg-[#d6b779] px-4 text-xs font-bold text-[#17130b] hover:bg-[#f0d48f] disabled:opacity-60">
              {busy ? "Sending…" : "Email me a reset link"}
            </button>
          </div>
        )}
        <button disabled={busy} className="ssa-button w-full min-h-13 rounded-xl shadow-[0_8px_22px_rgba(174,137,70,.18)] disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? "Verifying…" : "Sign in securely"}
        </button>
      </form>
      <div className="ssa-auth-divider">
        <span className="h-px flex-1 bg-[#eee8dc]" />or continue with<span className="h-px flex-1 bg-[#eee8dc]" />
      </div>
      <button type="button" disabled={busy} onClick={handleGoogle}
        className="ssa-auth-provider disabled:opacity-60">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.75 3.27-8.1Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.84 14.11A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.11V7.05H2.15A11 11 0 0 0 1 12c0 1.78.43 3.45 1.15 4.95l3.69-2.84Z"/><path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.53 10.53 0 0 0 12 1a11 11 0 0 0-9.85 6.05l3.69 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"/></svg>
        Continue with Google
      </button>
      {verificationPending && (
        <div className="space-y-3 rounded-xl border border-[#e8dfcc] bg-[#fbf8f1] p-4">
          <p className="text-sm font-bold text-[#28251f]">Verify your email to continue</p>
          <p className="text-xs leading-5 text-[#777064]">The Academy will keep this sign-in on hold until Firebase confirms your email address.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled={busy} onClick={handleResendVerification}
              className="min-h-10 rounded-lg border border-[#c9a45c] px-4 text-xs font-bold text-[#e1bd69] hover:bg-white/10 disabled:opacity-60">
              {busy ? "Please wait…" : "Resend verification email"}
            </button>
            <button type="button" disabled={busy} onClick={handleVerificationCheck}
              className="min-h-10 rounded-lg bg-[#d6b779] px-4 text-xs font-bold text-[#17130b] hover:bg-[#f0d48f] disabled:opacity-60">
              I’ve verified my email
            </button>
          </div>
        </div>
      )}
      {notice && <p role="status" className="rounded-xl border border-[#d8e5d4] bg-[#f3f8f1] p-3 text-xs leading-5 text-[#45623e]">{notice}</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
      {transitionStep && <SparkAuthTransition step={transitionStep} />}
    </div>
  );
}

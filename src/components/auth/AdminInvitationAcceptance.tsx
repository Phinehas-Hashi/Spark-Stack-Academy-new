"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";

export function AdminInvitationAcceptance({ token }: { token: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function accept(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const { auth } = getFirebaseClient();
      const credential = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      const idToken = await credential.user.getIdToken(true);
      const response = await fetch("/api/auth/accept-admin-invitation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, token }),
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error || "Invitation acceptance failed.");

      const csrfResponse = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (!csrfResponse.ok) throw new Error("Administrator access was activated, but secure sign-in could not be established.");
      const { csrfToken } = await csrfResponse.json() as { csrfToken: string };
      const sessionResponse = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ idToken }),
      });
      if (!sessionResponse.ok) throw new Error("Administrator access was activated. Sign in again through private staff access.");
      setSuccess(result.message || "Administrator access activated.");
      router.replace("/admin");
      router.refresh();
    } catch (cause) {
      const code = (cause as { code?: string })?.code;
      const messages: Record<string, string> = {
        "auth/invalid-credential": "The email or password is incorrect.",
        "auth/user-not-found": "No Firebase account exists for this email. Create an Academy account first.",
        "auth/wrong-password": "The password is incorrect.",
        "auth/invalid-email": "Enter a valid email address.",
        "auth/too-many-requests": "Too many sign-in attempts. Wait before trying again.",
      };
      setError((code && messages[code]) || (cause instanceof Error ? cause.message : "Invitation acceptance failed."));
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-2 h-12 w-full rounded-xl border border-[#ded8cb] bg-white px-4 text-sm text-[#24211b] outline-none focus:border-[#b8914d] focus:ring-2 focus:ring-[#c9a45c]/15";
  return <main className="grid min-h-screen place-items-center bg-[#f4f1eb] px-4 py-12">
    <section className="w-full max-w-lg rounded-3xl border border-[#e6e0d5] bg-white p-7 shadow-[0_24px_80px_rgba(31,27,20,.08)] sm:p-10">
      <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#987638]">Spark Stack · Private access</p>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[#191919]">Accept administrator invitation</h1>
      <p className="mt-3 text-sm leading-6 text-[#77736b]">Sign in using the Academy account associated with this invitation. The invitation is single-use, email-bound and expires after 48 hours.</p>
      <form onSubmit={accept} className="mt-7 space-y-5">
        <label className="block text-xs font-bold text-[#49463f]">Invited email address<input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className={field} /></label>
        <label className="block text-xs font-bold text-[#49463f]">Account password<div className="relative"><input required type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} className={field + " pr-16"} /><button type="button" onClick={() => setShowPassword(value => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#987638]">{showPassword ? "Hide" : "Show"}</button></div></label>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
        {success && <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-xs text-green-800">{success}</p>}
        <button disabled={busy || !token} className="w-full rounded-xl bg-[#191a1b] px-5 py-4 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-50">{busy ? "Verifying invitation…" : "Accept invitation and activate access"}</button>
      </form>
      <p className="mt-6 text-center text-[11px] leading-5 text-[#898377]">If you do not yet have an Academy account, register as a student or instructor first, then return to this invitation link.</p>
    </section>
  </main>;
}
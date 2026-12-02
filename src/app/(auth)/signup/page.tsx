"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSignup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    let createdUser: Awaited<ReturnType<typeof createUserWithEmailAndPassword>>["user"] | null = null;

    try {
      const cleanName = fullName.trim().replace(/\s+/g, " ");
      if (cleanName.length < 2 || cleanName.length > 100) {
        throw new Error("Enter your full name (2–100 characters).");
      }
      if (password.length < 8) {
        throw new Error("Your password must contain at least 8 characters.");
      }

      const { auth } = getFirebaseClient();
      const credential = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      createdUser = credential.user;
      await updateProfile(credential.user, { displayName: cleanName });

      const idToken = await credential.user.getIdToken();
      const registration = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, fullName: cleanName }),
      });
      const registrationResult = await registration.json() as { error?: string };
      if (!registration.ok) throw new Error(registrationResult.error ?? "We could not create your Academy profile.");

      const csrfResponse = await fetch("/api/auth/session", { method: "GET", credentials: "same-origin" });
      if (!csrfResponse.ok) throw new Error("Could not initialise a secure sign-in.");
      const { csrfToken } = await csrfResponse.json() as { csrfToken: string };
      const sessionResponse = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ idToken }),
      });
      if (!sessionResponse.ok) throw new Error("Your account was created, but automatic sign-in failed. Please sign in.");

      router.replace("/student");
      router.refresh();
    } catch (cause) {
      if (createdUser) {
        try {
          const { deleteUser } = await import("firebase/auth");
          await deleteUser(createdUser);
        } catch {
          // If rollback is blocked (for example, by a stale session), the error below remains actionable.
        }
      }
      setError(cause instanceof Error ? cause.message : "Registration failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-[#171717] p-12 text-white lg:flex">
        <Link href="/" className="text-sm font-black tracking-[.18em]">SPARK STACK <span className="text-[#dfc17e]">ACADEMY</span></Link>
        <div><p className="ssa-eyebrow">Start building</p><h1 className="mt-5 max-w-lg text-5xl font-semibold leading-tight">Make learning your advantage.</h1><p className="mt-5 max-w-md text-sm leading-7 text-white/55">Create your account and find the right place to grow.</p></div>
        <p className="text-xs text-white/40">Learn. Connect. Build. Work. Pay. Launch.</p>
      </section>
      <section className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-md">
          <Link href="/" className="text-xs font-bold text-[#987638]">← Back to Academy</Link>
          <p className="ssa-eyebrow mt-12">Create your account</p>
          <h2 className="mt-3 text-3xl font-semibold">Join Spark Stack</h2>
          <p className="mt-3 text-sm leading-6 text-[#77736b]">Your account will be created as an active student. Other portal roles require separate approval.</p>
          <form onSubmit={handleSignup} className="mt-8 space-y-4">
            <label className="block text-xs font-bold text-[#49463f]">Full name<input required minLength={2} maxLength={100} autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} className="mt-2 h-12 w-full rounded-lg border border-[#e5e0d5] bg-white px-4 text-sm outline-none focus:border-[#b8914d]" /></label>
            <label className="block text-xs font-bold text-[#49463f]">Email address<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-2 h-12 w-full rounded-lg border border-[#e5e0d5] bg-white px-4 text-sm outline-none focus:border-[#b8914d]" /></label>
            <label className="block text-xs font-bold text-[#49463f]">Password<input required type="password" minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="mt-2 h-12 w-full rounded-lg border border-[#e5e0d5] bg-white px-4 text-sm outline-none focus:border-[#b8914d]" /><span className="mt-1 block text-[11px] font-normal text-[#8b867d]">At least 8 characters.</span></label>
            <button disabled={busy} className="ssa-button w-full disabled:cursor-not-allowed disabled:opacity-60">{busy ? "Creating account…" : "Create student account"}</button>
          </form>
          {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
          <p className="mt-7 text-sm text-[#77736b]">Already registered? <Link href="/login" className="font-bold text-[#987638]">Sign in</Link></p>
        </div>
      </section>
    </main>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { LogOut, LoaderCircle } from "lucide-react";
import { getFirebaseClient } from "@/lib/firebase/client";
import { AcademyOverlay } from "@/components/ui/academy-overlay";

export function PortalLogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      const csrfResponse = await fetch("/api/auth/session", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!csrfResponse.ok) throw new Error("Could not initialise secure sign-out.");
      const { csrfToken } = await csrfResponse.json() as { csrfToken: string };
      const response = await fetch("/api/auth/session", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "X-CSRF-Token": csrfToken },
        cache: "no-store",
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(payload?.error || "Could not revoke the Academy session.");
      }

      try {
        const { auth } = getFirebaseClient();
        await signOut(auth);
      } catch {
        // Server-side session and refresh-token revocation already succeeded.
      }

      // The server session is revoked before the visual closing ceremony begins.
      setClosing(true);
      window.setTimeout(() => {
        router.replace("/login?signedOut=1");
        router.refresh();
      }, 2600);
    } catch (error) {
      setBusy(false);
      setErrorMessage(error instanceof Error ? error.message : "Sign-out failed. Please try again.");
    }
  }

  return (
    <>
      <button type="button" onClick={logout} disabled={busy}
        className="flex w-full items-center gap-3 rounded-xl border border-white/[.09] bg-white/[.035] px-3 py-3 text-left text-[12px] font-semibold text-white/75 transition hover:border-red-400/25 hover:bg-red-500/10 hover:text-red-200 disabled:opacity-60">
        {busy ? <LoaderCircle size={16} className="animate-spin" /> : <LogOut size={16} />}
        <span>{busy ? "Securing sign-out…" : "Sign out"}</span>
      </button>
      <AcademyOverlay open={Boolean(errorMessage)} onClose={() => setErrorMessage("")} title="Sign-out could not be completed" description="Your current session remains active. Retry sign-out or close this message." size="sm">
        <p className="text-xs leading-6 text-[#625d53]">{errorMessage}</p>
        <div className="mt-5 flex justify-end"><button type="button" onClick={() => setErrorMessage("")} className="rounded-lg bg-[#292a25] px-4 py-2.5 text-xs font-bold text-white">Close</button></div>
      </AcademyOverlay>
      {closing && (
        <div className="ssa-closing-ceremony" role="status" aria-live="polite">
          <div className="ssa-closing-glow" />
          <div className="ssa-closing-door ssa-closing-door-left"><span className="ssa-closing-panel" /></div>
          <div className="ssa-closing-door ssa-closing-door-right"><span className="ssa-closing-panel" /></div>
          <div className="ssa-closing-content">
            <div className="ssa-closing-seal">S</div>
            <p>SPARK STACK INTERNATIONAL TECH FIRM</p>
            <h2>THE ACADEMY IS NOW CLOSED</h2>
            <span>Your session has been securely terminated.</span>
            <small>THANK YOU FOR BEING PART OF SPARK STACK ACADEMY</small>
          </div>
        </div>
      )}
    </>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { LogOut, LoaderCircle } from "lucide-react";
import { getFirebaseClient } from "@/lib/firebase/client";

export function PortalLogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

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
      });
      if (!response.ok) throw new Error("Could not close the Academy session.");
      try {
        const { auth } = getFirebaseClient();
        await signOut(auth);
      } catch {
        // The server session has already been revoked; a missing client session is safe.
      }
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setBusy(false);
      window.alert(error instanceof Error ? error.message : "Sign-out failed. Please try again.");
    }
  }

  return (
    <button type="button" onClick={logout} disabled={busy}
      className="flex w-full items-center gap-3 rounded-xl border border-white/[.09] bg-white/[.035] px-3 py-3 text-left text-[12px] font-semibold text-white/75 transition hover:border-red-400/25 hover:bg-red-500/10 hover:text-red-200 disabled:opacity-60">
      {busy ? <LoaderCircle size={16} className="animate-spin" /> : <LogOut size={16} />}
      <span>{busy ? "Signing out…" : "Sign out"}</span>
    </button>
  );
}

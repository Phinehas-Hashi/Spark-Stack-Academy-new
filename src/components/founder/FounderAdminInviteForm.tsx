"use client";

import { useState, type FormEvent } from "react";
import { Copy, ShieldPlus } from "lucide-react";
import { AcademyOverlay } from "@/components/ui/academy-overlay";

export function FounderAdminInviteForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [open, setOpen] = useState(false);

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice(""); setInviteUrl("");
    try {
      const response = await fetch("/api/founder/admin-invitations", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const result = await response.json() as { error?: string; inviteUrl?: string; expiresAt?: string; expiresInHours?: number; email?: string };
      if (!response.ok || !result.inviteUrl) throw new Error(result.error || "The administrator invitation could not be created.");
      setInviteUrl(result.inviteUrl);
      setNotice(`A private invitation for ${result.email || email} is ready. It expires in ${result.expiresInHours ?? 48} hours under the current Founder security policy.`);
      setEmail("");
      window.dispatchEvent(new Event("ssa-admin-invitation-created"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The administrator invitation could not be created.");
    } finally { setBusy(false); }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setNotice("Invitation link copied. Share it directly with the intended administrator.");
    } catch {
      setError("Clipboard access was blocked. Select and copy the invitation link manually.");
    }
  }

  return <>
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e8dfce] bg-white p-5 sm:p-6">
      <div className="min-w-0 flex-1"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#987638]">Privileged account provisioning</p>
        <h2 className="mt-1 text-lg font-bold text-[#282720]">Invite an Academy administrator</h2>
        <p className="mt-2 max-w-2xl text-xs leading-5 text-[#77736b]">Create a private, email-bound, single-use invitation. The invitee creates a dedicated administrator login and completes verification.</p>
        <span className="mt-3 inline-flex rounded-full border border-[#e9e1d2] bg-[#faf8f2] px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-[#80602c]">Founder approval required</span>
      </div>
      <button type="button" onClick={() => { setError(""); setNotice(""); setOpen(true); }} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#242521] px-5 py-3.5 text-xs font-bold text-white hover:bg-[#414239]">
        <ShieldPlus size={15}/> Create private invitation
      </button>
    </section>
    <AcademyOverlay open={open} onClose={() => !busy && setOpen(false)} title="Invite an Academy administrator"
      description="The invitation is bound to the administrator’s email, can only be used once and expires under the current Founder security policy." variant="drawer">
      <form onSubmit={createInvitation} className="space-y-4">
        <label className="block text-xs font-semibold text-[#514d43]">Administrator email address
          <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="administrator@example.com"
            className="mt-2 h-12 w-full rounded-xl border border-[#e5dfd2] bg-white px-4 text-sm outline-none focus:border-[#b8914d] focus:ring-2 focus:ring-[#c9a45c]/15"/>
        </label>
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#242521] px-5 py-3.5 text-xs font-bold text-white disabled:opacity-50">{busy ? "Creating invitation…" : "Create admin invitation"}</button>
      </form>
      {inviteUrl && <div className="mt-5 rounded-xl border border-[#e8dfce] bg-[#fbf8f0] p-4">
        <p className="text-xs font-semibold text-[#514a3d]">Private invitation link</p>
        <input readOnly value={inviteUrl} aria-label="Administrator invitation link" className="mt-2 h-11 w-full rounded-lg border border-[#e3dccf] bg-white px-3 text-xs text-[#615c52]"/>
        <button type="button" onClick={() => void copyLink()} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#cbb991] px-4 py-2.5 text-xs font-semibold text-[#705a32]"><Copy size={13}/> Copy invitation link</button>
        <p className="mt-2 text-[10px] leading-5 text-[#837a68]">This link is shown once when created. Store and share it securely; do not post it publicly.</p>
      </div>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2.5 text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">{notice}</p>}
      <button type="button" onClick={() => setOpen(false)} disabled={busy} className="mt-6 w-full rounded-lg border border-[#e5dfd3] px-4 py-3 text-xs font-semibold text-[#625d53]">Close</button>
    </AcademyOverlay>
  </>;
}

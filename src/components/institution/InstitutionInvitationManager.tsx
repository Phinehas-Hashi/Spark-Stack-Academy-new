"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Copy, Plus, UserPlus } from "lucide-react";
import { AcademyConfirmDialog, AcademyOverlay } from "@/components/ui/academy-overlay";

type Invitation = { id: string; email: string; member_role: string; expires_at: string; accepted_at: string | null; revoked_at: string | null; created_at: string };

export default function InstitutionInvitationManager({ institutionId, canInviteAdmin }: { institutionId: string; canInviteAdmin: boolean }) {
  const [email, setEmail] = useState("");
  const [memberRole, setMemberRole] = useState("instructor");
  const [items, setItems] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<Invitation | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/institution/invitations?institutionId=${encodeURIComponent(institutionId)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not load invitations");
      setItems(payload.invitations ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load invitations");
    } finally { setLoading(false); }
  }, [institutionId]);

  useEffect(() => { void load(); }, [load]);

  async function create(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice(""); setInviteUrl("");
    try {
      const response = await fetch("/api/institution/invitations", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institutionId, email, memberRole }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not create invitation");
      setInviteUrl(payload.inviteUrl);
      setNotice(`Invitation created for ${payload.email}. Share the secure link with the invitee.`);
      setEmail("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create invitation");
    } finally { setBusy(false); }
  }

  async function revoke() {
    if (!pendingRevoke || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/institution/invitations", {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institutionId, invitationId: pendingRevoke.id }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not revoke invitation");
      setNotice("Invitation revoked.");
      setPendingRevoke(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not revoke invitation");
    } finally { setBusy(false); }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setNotice("Invitation link copied.");
    } catch {
      setError("Copy was blocked by your browser. Select and copy the invitation link manually.");
    }
  }

  const status = (item: Invitation) => item.accepted_at ? "Accepted" : item.revoked_at ? "Revoked" : new Date(item.expires_at) <= new Date() ? "Expired" : "Pending";

  return <div className="mb-6">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#9b783d]">Secure access</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#292a25]">Team invitations</h2>
        <p className="mt-1 text-xs text-[#77736b]">Invite staff and learners into this institution workspace.</p>
      </div>
      <button type="button" onClick={() => { setError(""); setNotice(""); setInviteOpen(true); }} className="inline-flex items-center gap-2 rounded-lg bg-[#292a25] px-4 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#414239]">
        <Plus size={15}/> Invite team member
      </button>
    </div>

    {error && <p role="alert" className="mb-4 rounded-lg border border-[#efd5d0] bg-[#fff7f5] px-4 py-3 text-xs text-[#a33d31]">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-lg border border-[#d9e9dc] bg-[#f4faf4] px-4 py-3 text-xs text-[#39714a]">{notice}</p>}

    <section className="rounded-2xl border border-[#e9e4da] bg-white p-5 shadow-[0_8px_28px_rgba(33,31,25,.035)] sm:p-6">
      <div className="flex items-center justify-between gap-3 border-b border-[#f0ede7] pb-4">
        <div><h3 className="text-sm font-semibold text-[#292a25]">Invitation register</h3>
          <p className="mt-1 text-[11px] text-[#898378]">Single-use links expire after seven days</p></div>
        <span className="rounded-full bg-[#f4f1e9] px-3 py-1 text-xs font-semibold text-[#77694f]">{items.length} records</span>
      </div>
      {loading ? <p className="py-8 text-sm text-[#898378]">Loading invitations…</p> : items.length ?
        <div className="divide-y divide-[#f0ede7]">{items.map(item => {
          const currentStatus = status(item);
          return <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-5 last:pb-1">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="break-all text-sm font-semibold text-[#33342d]">{item.email}</p>
                <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${currentStatus === "Accepted" ? "bg-[#edf5ee] text-[#42744a]" : currentStatus === "Pending" ? "bg-[#f8f0df] text-[#8d682a]" : "bg-[#f1efeb] text-[#77736b]"}`}>{currentStatus}</span>
              </div>
              <p className="mt-1 text-[10px] capitalize text-[#77736b]">{item.member_role.replaceAll("_", " ")} · Expires {new Date(item.expires_at).toLocaleString()}</p>
            </div>
            {currentStatus === "Pending" && <button type="button" onClick={() => setPendingRevoke(item)} disabled={busy} className="rounded-lg border border-[#ecd9d4] px-3 py-2 text-[11px] font-semibold text-[#9b493c] hover:bg-[#fff7f5] disabled:opacity-50">Revoke invitation</button>}
          </article>;
        })}</div> :
        <div className="py-12 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f5f0e5] text-[#98763b]"><UserPlus size={20}/></div>
          <p className="mt-4 text-sm font-semibold text-[#4d473c]">No invitations yet</p>
          <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-[#888176]">Create a secure invitation for an instructor, staff member, manager or student.</p>
        </div>}
    </section>

    <AcademyOverlay open={inviteOpen} onClose={() => !busy && setInviteOpen(false)} title="Invite a team member"
      description="Invitations are single-use, tied to the invitee’s Academy email and expire after seven days. The person must sign in before accepting." variant="drawer">
      <form onSubmit={create} className="space-y-4">
        <label className="block text-xs font-semibold text-[#5e5a51]">Academy account email
          <input type="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} placeholder="colleague@example.com"
            className="mt-1.5 w-full rounded-lg border border-[#e3dccf] bg-white px-3 py-3 text-sm outline-none focus:border-[#b28c4d]"/>
        </label>
        <label className="block text-xs font-semibold text-[#5e5a51]">Institution role
          <select value={memberRole} onChange={event => setMemberRole(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#e3dccf] bg-white px-3 py-3 text-sm outline-none focus:border-[#b28c4d]">
            <option value="instructor">Instructor</option><option value="staff">Staff member</option><option value="moderator">Moderator</option>
            <option value="department_manager">Department manager</option><option value="finance_manager">Finance manager</option><option value="student">Student</option>
            {canInviteAdmin && <option value="admin">Administrator</option>}
          </select>
        </label>
        <button disabled={busy} className="w-full rounded-lg bg-[#292a25] px-4 py-3 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Creating secure invitation…" : "Create invitation"}</button>
      </form>
      {inviteUrl && <div className="mt-5 rounded-xl border border-[#e8dfce] bg-[#fbf8f0] p-4">
        <p className="text-xs font-semibold text-[#514a3d]">Invitation link ready</p>
        <p className="mt-1 text-[11px] leading-5 text-[#777267]">Share this link with the invited person. It can only be accepted once.</p>
        <input readOnly value={inviteUrl} aria-label="Invitation link" className="mt-3 w-full rounded-lg border border-[#e3dccf] bg-white px-3 py-2.5 text-xs text-[#615c52]"/>
        <button type="button" onClick={() => void copy()} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#cbb991] px-3 py-2.5 text-xs font-semibold text-[#705a32]"><Copy size={13}/> Copy invitation link</button>
      </div>}
      {error && <p role="alert" className="mt-4 text-xs text-[#a33d31]">{error}</p>}
      {notice && <p role="status" className="mt-4 text-xs text-[#39714a]">{notice}</p>}
      <div className="mt-6 border-t border-[#eee8dc] pt-4">
        <button type="button" onClick={() => setInviteOpen(false)} disabled={busy} className="w-full rounded-lg border border-[#e5dfd3] px-4 py-3 text-xs font-semibold text-[#625d53]">Close</button>
      </div>
    </AcademyOverlay>

    <AcademyConfirmDialog open={Boolean(pendingRevoke)} onClose={() => !busy && setPendingRevoke(null)} onConfirm={() => void revoke()}
      title="Revoke this invitation?"
      description={pendingRevoke ? `The invitation sent to ${pendingRevoke.email} will no longer be accepted. This does not affect existing institution memberships.` : ""}
      confirmLabel="Revoke invitation" busy={busy} tone="danger"/>
  </div>;
}

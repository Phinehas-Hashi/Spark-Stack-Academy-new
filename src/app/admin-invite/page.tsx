import { AdminInvitationAcceptance } from "@/components/auth/AdminInvitationAcceptance";

export default async function AdminInvitePage({ searchParams }: { searchParams: Promise<{ token?: string; verified?: string }> }) {
  const { token = "", verified = "" } = await searchParams;
  const valid = /^[A-Za-z0-9_-]{32,200}$/.test(token);
  return valid
    ? <AdminInvitationAcceptance token={token} emailVerifiedReturn={verified === "1"} />
    : <main className="grid min-h-screen place-items-center bg-[#f4f1eb] px-5"><section className="max-w-md rounded-2xl border border-[#e6e0d5] bg-white p-8 text-center"><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">Private access</p><h1 className="mt-3 text-2xl font-semibold text-[#191919]">Invitation link unavailable</h1><p className="mt-3 text-sm leading-6 text-[#77736b]">This link is missing its invitation token. Ask the Academy Founder to issue a new invitation.</p></section></main>;
}

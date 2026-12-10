import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export const metadata = { title: "Account access review" };

export default async function AccountAccessPage({searchParams}:{searchParams:Promise<{reason?:string}>}) {
  const {reason=""}=await searchParams;
  const inactive=reason==="inactive";
  return <main className="flex min-h-screen items-center justify-center bg-[#f7f6f2] px-5 py-12">
    <section className="w-full max-w-xl rounded-3xl border border-[#e7e0d2] bg-white p-8 shadow-sm">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f7f0df] text-[#987638]"><ShieldAlert size={22}/></div>
      <h1 className="mt-6 text-2xl font-semibold text-[#24241f]">{inactive?"Your account needs review":"This portal is not assigned to your account"}</h1>
      <p className="mt-3 text-sm leading-7 text-[#6e6b62]">{inactive?"Your sign-in session has not been cleared, but the Academy cannot currently grant portal access to this account. Contact the Academy team for an account-status review.":"Your Academy session remains active. The portal you requested is not available to the role assigned to your account. Return to the correct workspace or contact support if you believe this is an error."}</p>
      <div className="mt-7 flex flex-wrap gap-3"><Link href="/help-center" className="inline-flex h-11 items-center rounded-lg bg-[#1b1c18] px-5 text-xs font-bold text-white">Open Help Center</Link><Link href="/" className="inline-flex h-11 items-center rounded-lg border border-[#e5dfd2] px-5 text-xs font-semibold text-[#76613b]">Academy home</Link></div>
    </section>
  </main>;
}

import Link from "next/link";
import { BadgeCheck, ShieldCheck } from "lucide-react";
import { CertificateVerificationForm } from "@/components/student/CertificateVerificationForm";

export const metadata = {
  title: "Public Certificate Verification",
  description: "Verify the authenticity and current status of a Spark Stack Academy certificate.",
  robots: { index: false, follow: true },
};

export default async function VerifyCertificatePage({searchParams}:{searchParams:Promise<{code?:string}>}) {
  const {code=""}=await searchParams;
  return <main className="min-h-screen bg-[#f7f6f2] text-[#22231f]">
    <header className="border-b border-[#e5dfd2] bg-[#fbfaf7]">
      <div className="mx-auto flex h-[76px] w-[min(1120px,calc(100%-40px))] items-center justify-between">
        <Link href="/" className="flex items-center gap-3"><img src="/brand/academy-mark.svg" alt="" className="h-10 w-10"/><span className="text-[11px] font-black tracking-[.17em]">SPARK STACK <span className="text-[#9b7940]">ACADEMY</span></span></Link>
        <Link href="/help-center" className="text-[11px] font-semibold text-[#76613b]">Help Center</Link>
      </div>
    </header>
    <section className="border-b border-[#e7e0d2] bg-[#191c17] text-white">
      <div className="mx-auto w-[min(920px,calc(100%-40px))] py-12 sm:py-16">
        <div className="flex items-center gap-3 text-[#d6b978]"><BadgeCheck size={21}/><p className="text-[9px] font-extrabold tracking-[.23em]">PUBLIC CREDENTIAL REGISTER</p></div>
        <h1 className="mt-4 text-4xl font-semibold tracking-[-.05em] sm:text-5xl">Certificate verification</h1>
        <p className="mt-5 max-w-2xl text-sm leading-7 text-white/60">Confirm whether a certificate was issued by Spark Stack Academy and check its current status. This service is public; neither the certificate holder nor the person checking it needs to sign in.</p>
      </div>
    </section>
    <section className="mx-auto grid w-[min(920px,calc(100%-40px))] gap-8 py-10 sm:py-14 lg:grid-cols-[1fr_290px]">
      <div><div className="mb-5"><p className="text-[9px] font-extrabold tracking-[.2em] text-[#987638]">CHECK A CREDENTIAL</p><h2 className="mt-2 text-xl font-semibold">Enter the verification code</h2><p className="mt-2 text-xs leading-6 text-[#77766d]">Use the unique code printed on the certificate. The certificate number alone may not be sufficient.</p></div><CertificateVerificationForm initialCode={code}/></div>
      <aside className="space-y-4">
        <div className="border border-[#e5dfd2] bg-white p-6"><ShieldCheck size={21} className="text-[#987638]"/><h2 className="mt-4 text-sm font-semibold">What the result means</h2><ul className="mt-3 space-y-3 text-xs leading-6 text-[#77766d]"><li><strong className="text-[#34342e]">Valid:</strong> The credential is recorded and currently active.</li><li><strong className="text-[#34342e]">Replaced:</strong> A newer certificate has superseded this one.</li><li><strong className="text-[#34342e]">Revoked or not found:</strong> The submitted code does not identify an active credential.</li></ul></div>
        <div className="border border-[#e5dfd2] bg-[#efede6] p-6"><h2 className="text-sm font-semibold">Privacy by design</h2><p className="mt-2 text-xs leading-6 text-[#77766d]">The verification result displays only the credential details needed to check authenticity. It does not expose the holder&apos;s account email, contact information or portal access.</p></div>
      </aside>
    </section>
    <footer className="border-t border-[#e5dfd2] bg-[#fbfaf7]"><div className="mx-auto flex w-[min(920px,calc(100%-40px))] flex-wrap justify-between gap-4 py-7 text-[10px] text-[#77766d]"><span>© {new Date().getFullYear()} Spark Stack Academy</span><div className="flex gap-5"><Link href="/">Home</Link><Link href="/faq">FAQs</Link><Link href="/privacy">Privacy</Link></div></div></footer>
  </main>;
}

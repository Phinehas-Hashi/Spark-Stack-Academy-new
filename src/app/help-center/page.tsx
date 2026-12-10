import Link from "next/link";
import { ArrowRight, BadgeCheck, BookOpen, CircleHelp, LifeBuoy, ShieldCheck } from "lucide-react";
import { PortalReturnLink } from "@/components/public/PortalReturnLink";

export const metadata = {
  title: "Help Center",
  description: "Official support and guidance for Spark Stack Academy learners, educators and institutions.",
};

const destinations = [
  { title: "Frequently asked questions", detail: "Answers about accounts, courses, enrolment, certificates, payments and Academy services.", href: "/faq", action: "Browse FAQs", icon: CircleHelp },
  { title: "Account and portal support", detail: "Return to your assigned workspace to create a support request and follow its progress.", href: "/login", action: "Open account access", icon: LifeBuoy },
  { title: "Certificate verification", detail: "Verify an Academy certificate using its unique verification code. No account is required.", href: "/verify-certificate", action: "Verify a certificate", icon: BadgeCheck },
  { title: "Policies and privacy", detail: "Read the Academy's terms, privacy notice, refund information and service policies.", href: "/legal", action: "Open policy centre", icon: ShieldCheck },
];

export default function HelpCenterPage() {
  return <main className="min-h-screen bg-[#f7f6f2] text-[#22231f]">
    <header className="border-b border-[#e5dfd2] bg-[#fbfaf7]">
      <div className="mx-auto flex min-h-[76px] w-[min(1120px,calc(100%-40px))] flex-wrap items-center justify-between gap-4 py-4">
        <Link href="/" className="flex items-center gap-3"><img src="/brand/academy-mark.svg" alt="" className="h-10 w-10"/><span className="text-[11px] font-black tracking-[.17em]">SPARK STACK <span className="text-[#9b7940]">ACADEMY</span></span></Link>
        <div className="flex flex-wrap items-center gap-5"><Link href="/faq" className="text-[11px] font-semibold text-[#68665e]">FAQs</Link><PortalReturnLink/></div>
      </div>
    </header>
    <section className="border-b border-[#e7e0d2] bg-[#191c17] text-white">
      <div className="mx-auto w-[min(1120px,calc(100%-40px))] py-14 sm:py-20">
        <p className="text-[9px] font-extrabold tracking-[.23em] text-[#d6b978]">SPARK STACK ACADEMY · SUPPORT</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-[-.05em] sm:text-6xl">Help, with a clear route forward.</h1>
        <p className="mt-5 max-w-2xl text-sm leading-7 text-white/60">Use the right support channel for your question. Signed-in users can return to their assigned portal without ending their Academy session.</p>
      </div>
    </section>
    <section className="mx-auto w-[min(1120px,calc(100%-40px))] py-12 sm:py-16">
      <div className="mb-8 flex items-end justify-between gap-4"><div><p className="text-[9px] font-extrabold tracking-[.2em] text-[#987638]">SUPPORT DIRECTORY</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">How can we help?</h2></div><BookOpen size={23} className="text-[#a18451]"/></div>
      <div className="grid gap-4 sm:grid-cols-2">
        {destinations.map(({title,detail,href,action,icon:Icon})=><article key={title} className="border border-[#e5dfd2] bg-white p-6 transition hover:border-[#c9ad78] hover:shadow-sm sm:p-7"><Icon size={22} className="text-[#987638]"/><h3 className="mt-5 text-base font-semibold">{title}</h3><p className="mt-2 min-h-12 text-xs leading-6 text-[#77766d]">{detail}</p>{title === "Account and portal support" ? <div className="mt-5"><PortalReturnLink/></div> : <Link href={href} className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-[#8b6a36]">{action}<ArrowRight size={14}/></Link>}</article>)}
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-[1fr_1fr]">
        <div className="border border-[#e5dfd2] bg-[#efede6] p-6"><h2 className="text-sm font-semibold">Protect your account</h2><p className="mt-2 text-xs leading-6 text-[#737268]">Never send your password, one-time verification code, Firebase ID token, full card number or payment PIN in a support request. Share only the details needed to identify the issue.</p></div>
        <div className="border border-[#e5dfd2] bg-white p-6"><h2 className="text-sm font-semibold">A temporary session issue?</h2><p className="mt-2 text-xs leading-6 text-[#737268]">A service-verification interruption should not be treated as a sign-out. The Academy now has a separate session-recovery route so temporary verification failures can be retried without clearing your session.</p><Link href="/session-check" className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-[#8b6a36]">Session recovery information <ArrowRight size={14}/></Link></div>
      </div>
    </section>
    <footer className="border-t border-[#e5dfd2] bg-[#fbfaf7]"><div className="mx-auto flex w-[min(1120px,calc(100%-40px))] flex-wrap justify-between gap-4 py-7 text-[10px] text-[#77766d]"><span>© {new Date().getFullYear()} Spark Stack Academy</span><div className="flex gap-5"><Link href="/">Home</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/faq">FAQs</Link></div></div></footer>
  </main>;
}

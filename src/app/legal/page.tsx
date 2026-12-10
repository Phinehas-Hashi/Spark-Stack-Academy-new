import Link from "next/link";
import { ArrowRight, FileText, LockKeyhole, ShieldCheck, Users, Wallet } from "lucide-react";

export const metadata = {
  title: "Policies & Legal Information",
  description: "Official terms, privacy and service policies for Spark Stack Academy.",
};

const policies = [
  { title: "Terms and Conditions", description: "The terms governing Academy accounts, courses, platform access and services.", href: "/terms", icon: FileText },
  { title: "Privacy Policy", description: "What personal information the Academy handles, why it is used and the choices available to you.", href: "/privacy", icon: LockKeyhole },
  { title: "Refund and Cancellation Policy", description: "Payment confirmation, exceptional refund review, cancellations and payment disputes.", href: "/refund-policy", icon: Wallet },
  { title: "Cookie Policy", description: "Essential session technologies and the Academy's approach to optional tracking.", href: "/legal/cookies", icon: ShieldCheck },
  { title: "Intellectual Property Policy", description: "Ownership and permitted use of Academy marks, platform materials and course content.", href: "/legal/ip", icon: FileText },
  { title: "Instructor Terms", description: "Instructor responsibilities, course publication, learner protection and commercial terms.", href: "/legal/instructor", icon: Users },
  { title: "Institution Terms", description: "Organisation applications, workspace responsibilities, learner data and subscriptions.", href: "/legal/institution", icon: Users },
  { title: "Acceptable Use & Community Standards", description: "Security, respectful conduct, academic integrity and platform enforcement.", href: "/legal/acceptable", icon: ShieldCheck },
];

export default function LegalIndexPage() {
  return <main className="min-h-screen bg-[#f7f6f2] text-[#22231f]">
    <header className="border-b border-[#e5dfd2] bg-[#fbfaf7]"><div className="mx-auto flex h-[76px] w-[min(1120px,calc(100%-40px))] items-center justify-between"><Link href="/" className="text-[11px] font-black tracking-[.17em]">SPARK STACK <span className="text-[#9b7940]">ACADEMY</span></Link><Link href="/help-center" className="text-[11px] font-semibold text-[#76613b]">Help Center</Link></div></header>
    <section className="bg-[#191c17] text-white"><div className="mx-auto w-[min(1120px,calc(100%-40px))] py-14 sm:py-20"><p className="text-[9px] font-extrabold tracking-[.23em] text-[#d6b978]">TRANSPARENCY · ACCOUNTABILITY · TRUST</p><h1 className="mt-4 text-4xl font-semibold tracking-[-.05em] sm:text-6xl">Policies & legal information</h1><p className="mt-5 max-w-2xl text-sm leading-7 text-white/60">The policies that explain how Spark Stack Academy operates, how accounts and learning services are used, and how we handle important requests.</p></div></section>
    <section className="mx-auto w-[min(1120px,calc(100%-40px))] py-12 sm:py-16"><div className="grid gap-4 sm:grid-cols-2">{policies.map(({title,description,href,icon:Icon})=><Link key={href} href={href} className="group flex gap-4 border border-[#e5dfd2] bg-white p-6 transition hover:border-[#c9ad78] hover:shadow-sm"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f5f0e5] text-[#987638]"><Icon size={20}/></span><span className="min-w-0"><strong className="block text-sm font-semibold">{title}</strong><span className="mt-2 block text-xs leading-6 text-[#77766d]">{description}</span><span className="mt-4 inline-flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider text-[#8b6a36]">Read policy <ArrowRight size={13} className="transition group-hover:translate-x-1"/></span></span></Link>)}</div>
      <p className="mt-9 border border-[#e7dfce] bg-[#f0ede5] p-5 text-xs leading-6 text-[#6f695d]">Policies are published to explain the Academy&apos;s current service rules and intended data practices. They are not a substitute for legal advice. The Academy reviews these documents as its services, providers and applicable requirements change. Where a mandatory legal right applies, the policy does not remove that right.</p>
    </section>
    <footer className="border-t border-[#e5dfd2] bg-[#fbfaf7]"><div className="mx-auto flex w-[min(1120px,calc(100%-40px))] flex-wrap justify-between gap-4 py-7 text-[10px] text-[#77766d]"><span>© {new Date().getFullYear()} Spark Stack Academy</span><div className="flex gap-5"><Link href="/">Home</Link><Link href="/faq">FAQs</Link><Link href="/help-center">Help Center</Link></div></div></footer>
  </main>;
}

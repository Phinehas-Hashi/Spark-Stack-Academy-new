import Link from "next/link";
import { ArrowRight, BadgeCheck, BookOpen, CircleHelp, CreditCard, LifeBuoy, ShieldCheck } from "lucide-react";
import { StudentPageHeader, StudentPanel } from "@/components/student/student-shell";

const topics = [
  { title: "Courses and learning access", detail: "If a course, lesson or assessment is unavailable, confirm that your enrolment is active. Include the course title and lesson name when reporting the issue.", icon: BookOpen },
  { title: "Payments and transactions", detail: "A payment is confirmed only after the provider record has been validated by the Academy. Keep the transaction reference and receipt for reconciliation enquiries.", icon: CreditCard },
  { title: "Certificates", detail: "Issued certificates appear in your Certificates area. Anyone can verify a certificate using its public verification code without signing in.", icon: BadgeCheck },
  { title: "Account and security", detail: "Never share your password, one-time verification code or payment PIN. If a temporary session check fails, retry the portal rather than signing out.", icon: ShieldCheck },
];

export default function HelpCenterPage() {
  return <>
    <StudentPageHeader eyebrow="Student services · Support desk" title="Help & support" description="Find the right guidance, submit a support request and keep track of the issue until it is resolved."/>
    <section className="mb-6 grid gap-3 sm:grid-cols-2">
      {topics.map(({title,detail,icon:Icon})=><StudentPanel key={title} title={title}><div className="flex items-start gap-3"><Icon size={19} className="mt-0.5 shrink-0 text-[#a18451]"/><p className="text-xs leading-6 text-[#77736b]">{detail}</p></div></StudentPanel>)}
    </section>
    <section className="rounded-2xl border border-[#e8e1d4] bg-white p-5 sm:p-6">
      <div className="flex items-start gap-3"><LifeBuoy size={20} className="mt-0.5 text-[#987638]"/><div><h2 className="text-sm font-semibold text-[#29271f]">Contact the Academy support team</h2><p className="mt-2 max-w-2xl text-xs leading-6 text-[#77736b]">Create a ticket for a course, payment, certificate or account issue. Include the relevant reference and a clear description. Do not attach passwords, one-time codes or full payment credentials.</p></div></div>
      <div className="mt-5 flex flex-wrap gap-3"><Link href="/student/report" className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1b1b18] px-5 text-xs font-semibold text-white">Create support ticket <ArrowRight size={14}/></Link><Link href="/faq" className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#e5e0d6] bg-white px-5 text-xs font-semibold text-[#80602c]"><CircleHelp size={15}/> Browse FAQs</Link><Link href="/verify-certificate" className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#e5e0d6] bg-white px-5 text-xs font-semibold text-[#80602c]"><BadgeCheck size={15}/> Public certificate check</Link></div>
    </section>
    <p className="mt-4 text-[10px] leading-5 text-[#969086]">For general guidance, the public Help Center remains available even when you are not signed in. Visiting public support pages does not sign you out of your Academy account.</p>
  </>;
}

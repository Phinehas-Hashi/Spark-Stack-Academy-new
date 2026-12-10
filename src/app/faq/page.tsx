import Link from "next/link";
import { ArrowRight, ArrowUpRight, BadgeCheck, BookOpen, ShieldCheck } from "lucide-react";
import { FAQContent } from "@/components/public/FAQContent";
import { PortalReturnLink } from "@/components/public/PortalReturnLink";

const groups: {title:string;items:[string,string][]}[] = [
  { title: "Accounts & access", items: [
    ["How do I create an account?","Choose Create account and register through the student or instructor pathway. Provide accurate information and complete email verification when prompted. Institution access follows the institution application process."],
    ["Can I register as an administrator or Founder?","No. Privileged roles are provisioned through controlled invitation or Founder-authorised processes. They are not available through public signup."],
    ["I cannot access my account. What should I do?","Check your email address and password, confirm your email if required, and use password recovery if necessary. If the Academy reports a temporary session-verification issue, retry after a short wait; the session recovery page does not sign you out."],
    ["Can I change my country or region?","Country and region are protected account attributes. Where a change is necessary, submit a review request through the Academy's account-support process. Eligibility and review conditions apply."]
  ]},
  { title: "Courses & learning", items: [
    ["How do I enrol in a course?","Open the course catalogue, review the course description, delivery format, price and access conditions, then follow the enrolment and payment instructions. Access is granted after the Academy validates the transaction."],
    ["Where can I see my deadlines?","Use the Student Calendar to review published assignment deadlines associated with your active course enrolments. Only deadlines configured by the relevant instructor or Academy team will appear."],
    ["How do certificates work?","A certificate is issued when the Academy records that the applicable course requirements have been met. Issued certificates appear in your Certificates area and can be checked by anyone using the public certificate verification page."],
    ["What is Spark XP?","XP recognises eligible learning activity. XP, levels and badges are engagement features; they are not cash, academic credits or a substitute for formal assessment and certificates."]
  ]},
  { title: "Teaching & institutions", items: [
    ["How do I become an instructor?","Use the instructor registration pathway and provide accurate information about your expertise. Instructor approval and course publication are separate review decisions."],
    ["How are courses reviewed?","Courses submitted for publication are subject to Academy quality, accuracy, safety and rights checks before approval."],
    ["How do institutions join?","An organisation may submit an institution application. The Academy reviews the organisation and communicates any approval, onboarding and commercial requirements."]
  ]},
  { title: "Payments & support", items: [
    ["When is a payment considered successful?","A payment is successful only after the Academy receives and validates confirmation from the payment provider. A pending prompt, screenshot or unverified message is not proof of payment."],
    ["Where can I find payment records?","Students can review available transaction records in the Payments area. Keep the provider transaction reference for support enquiries. Never send passwords, one-time codes or full card credentials."],
    ["How do I contact support?","Use the Help Center or the support option inside your signed-in portal. Include the relevant course, certificate or transaction reference, but only share information needed to investigate the issue."]
  ]}
];

export const metadata = {
  title: "Frequently Asked Questions",
  description: "Answers about Spark Stack Academy accounts, courses, certificates, payments and support.",
};

export default function FAQPage() {
  return <main className="min-h-screen bg-[#f7f6f2] text-[#22231f]">
    <header className="border-b border-[#e5dfd2] bg-[#fbfaf7]">
      <div className="mx-auto flex min-h-[76px] w-[min(1120px,calc(100%-40px))] flex-wrap items-center justify-between gap-4 py-4">
        <Link href="/" className="flex items-center gap-3"><img src="/brand/academy-mark.svg" alt="" className="h-10 w-10"/><span className="text-[11px] font-black tracking-[.17em]">SPARK STACK <span className="text-[#9b7940]">ACADEMY</span></span></Link>
        <div className="flex flex-wrap items-center gap-5"><Link href="/help-center" className="text-[11px] font-semibold text-[#68665e]">Help Center</Link><Link href="/verify-certificate" className="text-[11px] font-semibold text-[#68665e]">Verify certificate</Link><PortalReturnLink/></div>
      </div>
    </header>
    <section className="border-b border-[#e7e0d2] bg-[#191c17] text-white">
      <div className="mx-auto w-[min(1120px,calc(100%-40px))] py-14 sm:py-20">
        <p className="text-[9px] font-extrabold tracking-[.23em] text-[#d6b978]">ACADEMY KNOWLEDGE DESK</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-[-.05em] sm:text-6xl">Answers, clearly.</h1>
        <p className="mt-5 max-w-2xl text-sm leading-7 text-white/60">Find practical guidance for Academy accounts, learning, teaching, institutions, payments and certificates.</p>
      </div>
    </section>
    <div className="mx-auto grid w-[min(1120px,calc(100%-40px))] gap-10 py-12 lg:grid-cols-[minmax(0,1fr)_270px] lg:py-16">
      <div><FAQContent groups={groups}/></div>
      <aside className="space-y-4">
        <div className="border border-[#e5dfd2] bg-white p-6"><BookOpen size={20} className="text-[#9a7840]"/><h2 className="mt-4 text-sm font-bold">Need guided support?</h2><p className="mt-2 text-xs leading-6 text-[#77736b]">Visit the Help Center for support pathways and account guidance.</p><Link href="/help-center" className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-[#8b6a36]">Open Help Center <ArrowRight size={14}/></Link></div>
        <div className="border border-[#e5dfd2] bg-[#efede6] p-6"><BadgeCheck size={20} className="text-[#9a7840]"/><h2 className="mt-4 text-sm font-bold">Verify a certificate</h2><p className="mt-2 text-xs leading-6 text-[#77736b]">Check the authenticity and current status of an Academy credential without signing in.</p><Link href="/verify-certificate" className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-[#8b6a36]">Open verification <ArrowUpRight size={14}/></Link></div>
        <div className="border border-[#e5dfd2] bg-white p-6"><ShieldCheck size={20} className="text-[#9a7840]"/><h2 className="mt-4 text-sm font-bold">Policies & trust</h2><p className="mt-2 text-xs leading-6 text-[#77736b]">Review Academy terms, privacy information and service policies.</p><Link href="/legal" className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-[#8b6a36]">Policy centre <ArrowRight size={14}/></Link></div>
      </aside>
    </div>
    <footer className="border-t border-[#e5dfd2] bg-[#fbfaf7]"><div className="mx-auto flex w-[min(1120px,calc(100%-40px))] flex-wrap justify-between gap-4 py-7 text-[10px] text-[#77766d]"><span>© {new Date().getFullYear()} Spark Stack Academy</span><div className="flex gap-5"><Link href="/">Home</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link></div></div></footer>
  </main>;
}

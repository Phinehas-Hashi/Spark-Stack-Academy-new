import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

const groups = [
  { title: "Accounts & access", items: [
    ["How do I create an account?","Choose Create account and register as a student or instructor. Provide accurate information and verify your email address when prompted. Institution access follows the institution application process."],
    ["Can I register as an administrator or Founder?","No. Privileged roles are provisioned through controlled invitation or Founder-only processes. They are not available through public signup."],
    ["I cannot sign in. What should I do?","Check that you are using the email address associated with your account, confirm your email if required, and use the password recovery option. If access remains unavailable, contact support."],
    ["Can I change my country or region?","Country and region are protected account attributes. Where a change is necessary, submit a review request through the Academy support channel. Eligibility and review conditions apply."]
  ]},
  { title: "Courses & learning", items: [
    ["How do I enrol in a course?","Open the course catalogue, review the course information and price, and follow the enrolment and payment instructions. Access is granted after the Academy confirms the transaction."],
    ["Where can I see my deadlines?","Use the Student Calendar to review published assignment deadlines associated with your active and completed course enrolments. Other event types will appear as calendar capabilities are introduced."],
    ["How do certificates work?","Eligible course completion is recorded by the Academy. When a certificate is issued, it appears in your Certificates area with its reference number and issue date."],
    ["What is XP?","XP is an experience-point record used to recognise eligible learning activity. The Academy's achievement features are being expanded; points should not be treated as a qualification or cash value."]
  ]},
  { title: "Teaching & institutions", items: [
    ["How do I become an instructor?","Register using the instructor pathway and provide your expertise and requested profile details. Instructor applications are reviewed separately from course publication."],
    ["How are courses reviewed?","Courses submitted for publication are subject to Academy review. A course must meet the platform's required content and quality checks before approval."],
    ["How do institutions join?","An organisation can submit an institution application. The Academy reviews the application and communicates the outcome and any onboarding requirements."]
  ]},
  { title: "Payments & support", items: [
    ["When is a payment considered successful?","A payment is considered successful only after the Academy receives and validates confirmation from the payment provider. A pending prompt or screenshot alone is not proof of payment."],
    ["Where can I find payment records?","Students can review recorded transactions in the Payments area. Keep the provider reference for support enquiries. Downloadable branded receipts are part of the document improvements planned for the platform."],
    ["How do I contact support?","Use the Help Center or the support option within your portal. Include the relevant course, transaction reference or ticket number, but never include your password, one-time code or full payment credentials."]
  ]}
];
export const metadata = { title: "Frequently Asked Questions" };
export default function FAQPage() {
  return <main className="min-h-screen bg-[#f7f6f2] px-5 py-12 sm:px-8"><div className="mx-auto max-w-4xl">
    <Link href="/" className="inline-flex items-center gap-2 text-[11px] font-bold text-[#8c6b38]"><ArrowLeft size={14}/> Spark Stack Academy</Link>
    <p className="ssa-eyebrow mt-12">Help & information</p><h1 className="mt-3 text-4xl font-semibold tracking-[-.045em] sm:text-5xl">Frequently asked questions</h1><p className="mt-5 max-w-2xl text-sm leading-7 text-[#707067]">Clear answers about Academy accounts, learning, teaching, institutions and payments.</p>
    <div className="mt-10 space-y-8">{groups.map(group=><section key={group.title}><h2 className="mb-3 text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9a7840]">{group.title}</h2><div className="divide-y divide-[#e8e3d8] border-y border-[#e8e3d8] bg-[#fbfaf7]">{group.items.map(([question,answer])=><details key={question} className="group px-5 py-4"><summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-[13px] font-semibold text-[#282922] marker:hidden">{question}<span className="text-lg font-normal text-[#a18451] transition group-open:rotate-45">+</span></summary><p className="max-w-3xl pt-3 pr-7 text-[12px] leading-6 text-[#707067]">{answer}</p></details>)}</div></section>)}</div>
    <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border border-[#ded7c8] bg-[#f0ede5] p-5"><div><p className="text-[13px] font-semibold">Still need help?</p><p className="mt-1 text-[11px] text-[#77766d]">Contact the Academy through your signed-in portal.</p></div><Link href="/login" className="inline-flex items-center gap-2 text-[11px] font-bold text-[#8c6b38]">Go to sign in <ArrowUpRight size={14}/></Link></div>
  </div></main>;
}

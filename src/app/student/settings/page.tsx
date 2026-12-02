import Link from "next/link";
import { ArrowUpRight, Bell, BookOpen, LockKeyhole, ShieldCheck, UserRound, WalletCards } from "lucide-react";
import { StudentPageHeader } from "@/components/student/student-shell";

const sections = [
  { title: "Personal information", description: "Keep your Academy identity accurate and up to date.", icon: UserRound, href: "/student/profile", action: "Manage profile", detail: "Name and account details" },
  { title: "Sign-in & security", description: "Your password and sign-in credentials are protected by Firebase Authentication.", icon: LockKeyhole, href: "/login", action: "Account recovery", detail: "Password and authentication" },
  { title: "Notifications", description: "Review course updates, instructor messages, announcements and account alerts.", icon: Bell, href: "/student/notifications", action: "View notifications", detail: "Updates and communication" },
  { title: "Learning preferences", description: "Keep track of your learning schedule, active courses and milestones.", icon: BookOpen, href: "/student/calendar", action: "Open learning calendar", detail: "Study activity and schedule" },
  { title: "Payments & billing", description: "Review your course transactions and available payment records.", icon: WalletCards, href: "/student/payments", action: "View payment history", detail: "Transactions and receipts" },
  { title: "Privacy & account protection", description: "Student records are accessed through authenticated server-side requests. Never share passwords or verification codes.", icon: ShieldCheck, href: "/student/help-center", action: "Get account support", detail: "Privacy and support" },
];

export default function SettingsPage() {
  return <>
    <StudentPageHeader eyebrow="Workspace controls" title="Settings & security" description="Manage your Academy identity, account access and learning workspace from one place." />
    <section className="mb-6 overflow-hidden rounded-2xl border border-[#2d2c26] bg-[#171815] p-5 text-white shadow-[0_12px_35px_rgba(20,20,16,.12)] sm:p-6">
      <div className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#d7b66f]/25 bg-[#d7b66f]/10 text-[#e4c984]"><ShieldCheck size={21}/></span>
        <div><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#e0c27d]">Account protection</p><h2 className="mt-1 text-base font-bold">Your learning account is protected</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-white/55">Authentication is handled securely. Academy profile and learning data are managed separately from your sign-in credentials.</p></div>
      </div>
    </section>
    <div className="mb-4 flex items-center justify-between"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9b7a3e]">Control centre</p><h2 className="mt-1 text-lg font-bold tracking-tight text-[#25241f]">Account & workspace</h2></div><span className="rounded-full border border-[#e5dfd2] bg-white px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-[#82775f]">Student settings</span></div>
    <div className="grid gap-3 md:grid-cols-2">
      {sections.map(({title,description,icon:Icon,href,action,detail}) => <article key={title} className="group rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_5px_22px_rgba(30,27,20,.03)] transition hover:-translate-y-0.5 hover:border-[#d4bd89] hover:shadow-[0_12px_28px_rgba(30,27,20,.07)]">
        <div className="flex items-start justify-between gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f5f0e5] text-[#98763b]"><Icon size={18}/></span><span className="rounded-full bg-[#f7f6f2] px-2.5 py-1 text-[9px] font-semibold text-[#8c8578]">{detail}</span></div>
        <h3 className="mt-4 text-[14px] font-bold text-[#25241f]">{title}</h3><p className="mt-1 min-h-[40px] text-xs leading-5 text-[#77736b]">{description}</p>
        <Link href={href} className="mt-4 inline-flex items-center gap-2 text-[11px] font-bold text-[#88672f] transition group-hover:text-[#60451d]">{action}<ArrowUpRight size={14}/></Link>
      </article>)}
    </div>
  </>;
}

"use client";
import { AcademyNotificationBell, AcademyMaintenanceBanner } from "@/components/notifications/AcademySignals";
import { PortalLogoutButton } from "@/components/auth/PortalLogoutButton";
import { SparkVerifiedBadge } from "@/components/verification/SparkVerifiedBadge";
import type { VerificationPublicState } from "@/lib/verification/types";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Activity, Award, Bell, BookOpen, CalendarDays, ChevronRight, Download, FileText, Bot,
  CircleHelp, Compass, CreditCard, GraduationCap, LayoutDashboard,
  Menu, MessageSquare, Search, Settings, ShieldCheck,
  Trophy, UserRound, X, ClipboardList, type LucideIcon,
} from "lucide-react";

const groups: { label: string; items: [string, string, LucideIcon][] }[] = [
  { label: "Workspace", items: [
    ["Overview", "/student", LayoutDashboard],
    ["Discover courses", "/student/courses", Compass],
    ["My learning", "/student/my-courses", BookOpen],
    ["Learning progress", "/student/learning-progress", Activity],
    ["Spark AI", "/student/spark-ai", Bot],
  ]},
  { label: "Study tools", items: [
    ["Assignments", "/student/assignments", ClipboardList],
    ["Quizzes", "/student/quizzes", GraduationCap],
    ["Certificates", "/student/certificates", Award],
    ["Digital resources", "/student/digital-products", FileText],
    ["My digital library", "/student/digital-library", Download],
    ["Achievements", "/student/achievements", Trophy],
    ["Calendar", "/student/calendar", CalendarDays],
  ]},
  { label: "Communication", items: [
    ["Announcements", "/student/announcements", Bell],
    ["Messages", "/student/messages", MessageSquare],
    ["Payments", "/student/payments", CreditCard],
  ]},
  { label: "Account", items: [
    ["My profile", "/student/profile", UserRound],
    ["Settings", "/student/settings", Settings],
    ["Spark Verified", "/student/verification", ShieldCheck],
    ["Help & support", "/student/help-center", CircleHelp],
  ]},
];

const allItems = groups.flatMap((group) => group.items);

export function StudentShell({ children, name, avatarUrl, verification, sparkVerifiedEnabled = false }: { children: ReactNode; name: string; avatarUrl: string | null; verification?: VerificationPublicState | null; sparkVerifiedEnabled?: boolean }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "S";
  const active = allItems.find(([, href]) => href === "/student" ? pathname === href : pathname === href || pathname.startsWith(href + "/"));
  const pageTitle = active?.[0] ?? "Student workspace";
  const visibleGroups = sparkVerifiedEnabled ? groups : groups.map(group => ({ ...group, items: group.items.filter(([, href]) => href !== "/student/verification") }));

  function Navigation({ mobile = false }: { mobile?: boolean }) {
    return <nav className="ssa-student-nav space-y-6">
      {visibleGroups.map((group) => <div key={group.label}>
        <p className="mb-2 px-3 text-[9px] font-extrabold uppercase tracking-[.2em] text-[#85817a]">{group.label}</p>
        <div className="space-y-1">
          {group.items.map(([label, href, Icon]) => {
            const selected = href === "/student" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
            return <Link key={href} href={href} onClick={() => mobile && setMobileOpen(false)}
              aria-current={selected ? "page" : undefined}
              className={`group flex items-center gap-3 rounded-xl px-3 py-[11px] text-[12px] font-semibold transition-all ${selected ? "bg-[#d7b66f] text-[#171611] shadow-[0_7px_20px_rgba(215,182,111,.13)]" : "text-[#c4c0b8] hover:bg-white/[.07] hover:text-white"}`}>
              <Icon size={16} strokeWidth={selected ? 2.3 : 1.8} />
              <span className="flex-1">{label}</span>
              {selected && <ChevronRight size={14} />}
            </Link>;
          })}
        </div>
      </div>)}
    </nav>;
  }

  return <div className="ssa-student min-h-screen bg-[#f1f0ec] text-[#20201d]">
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[272px] flex-col border-r border-white/[.07] bg-[#151614] px-4 py-5 text-white lg:flex">
      <Link href="/student" className="flex items-center gap-3 px-2 pb-6">
        <img src="/brand/academy-mark.svg" alt="" className="h-11 w-11"/>
        <span><span className="block text-[13px] font-black tracking-[.13em]">SPARK STACK</span><span className="mt-0.5 block text-[9px] font-bold tracking-[.3em] text-[#d7b66f]">ACADEMY</span></span>
      </Link>
      <div className="mx-2 mb-5 rounded-xl border border-white/[.08] bg-white/[.035] px-3 py-3">
        <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.6)]"/><span className="text-[9px] font-bold uppercase tracking-[.18em] text-[#c9c5bb]">Student workspace</span></div>
        <p className="mt-2 text-[11px] font-medium text-white/55">Your learning command centre</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1"><Navigation /></div>
      <div className="mt-5 rounded-xl border border-[#d7b66f]/20 bg-gradient-to-br from-[#2b281f] to-[#1c1d19] p-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#d7b66f]/15 text-[#e4c984]"><ShieldCheck size={16}/></div>
        <p className="mt-3 text-[11px] font-bold text-white">Your space. Your progress.</p>
        <p className="mt-1 text-[10px] leading-4 text-white/50">Learn with focus. Build skills that move you forward.</p>
      </div>
      <p className="px-2 pt-4 pb-3 text-[9px] tracking-wide text-white/30">SPARK STACK ACADEMY · STUDENT</p>
      <PortalLogoutButton />
    </aside>

    {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden">
      <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm"/>
      <aside className="relative flex h-full w-[min(86vw,320px)] flex-col overflow-hidden border-r border-white/10 bg-[#151614] px-4 py-5 text-white shadow-2xl">
        <div className="mb-7 flex items-center justify-between"><Link href="/student" onClick={() => setMobileOpen(false)} className="flex items-center gap-3"><img src="/brand/academy-mark.svg" alt="" className="h-10 w-10"/><span className="text-xs font-black tracking-widest">SPARK STACK<br/><span className="text-[9px] text-[#d7b66f]">ACADEMY</span></span></Link><button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="rounded-lg p-2 text-white/70 hover:bg-white/10"><X size={19}/></button></div>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1"><Navigation mobile /></div>
        <div className="mt-4 border-t border-white/10 pt-4"><PortalLogoutButton /></div>
      </aside>
    </div>}

    <main className="min-h-screen lg:pl-[272px]">
      <header className="sticky top-0 z-20 border-b border-[#e5e1d8] bg-[#fbfaf7]/95 shadow-[0_4px_20px_rgba(22,22,18,.035)] backdrop-blur-xl">
        <div className="flex h-[76px] items-center gap-3 px-4 sm:px-6 xl:px-9">
          <button onClick={() => setMobileOpen(true)} aria-label="Open navigation" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e7e2d8] bg-white text-[#292820] lg:hidden"><Menu size={19}/></button>
          <div className="min-w-0 flex-1">
            <p className="hidden text-[9px] font-extrabold uppercase tracking-[.22em] text-[#a08043] sm:block">Spark Stack Academy / Student</p>
            <h1 className="truncate text-[15px] font-bold tracking-tight text-[#24231e] sm:mt-1 sm:text-[17px]">{pageTitle}</h1>
          </div>
          <form action="/student/courses" className="hidden w-full max-w-[270px] items-center gap-2 rounded-xl border border-[#e7e2d8] bg-white px-3 py-2.5 md:flex">
            <Search size={15} className="shrink-0 text-[#a18a5b]"/>
            <input name="q" aria-label="Search courses" placeholder="Search the Academy..." className="w-full bg-transparent text-[11px] outline-none placeholder:text-[#a7a298]"/>
            <kbd className="rounded border border-[#eeeae2] px-1.5 py-0.5 text-[9px] text-[#9b968b]">↵</kbd>
          </form>
          <AcademyNotificationBell/>
          <Link href="/student/profile" className="flex shrink-0 items-center gap-2 rounded-xl border border-[#e7e2d8] bg-white py-1.5 pl-1.5 pr-2.5 transition hover:border-[#d7b66f]">
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-[#1a1b18] text-[10px] font-extrabold text-[#e3c77f]" style={avatarUrl ? { backgroundImage: `url("${avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>{avatarUrl ? "" : initials}</span>
            <span className="hidden max-w-[110px] sm:block"><span className="block truncate text-[10px] font-bold text-[#292820]">{name}</span><span className="block text-[9px] text-[#918b80]">Student account</span>{verification && <span className="mt-1 block"><SparkVerifiedBadge verification={verification} size="sm" /></span>}</span>
          </Link>
        </div>
        <div className="h-px bg-gradient-to-r from-transparent via-[#d7b66f]/50 to-transparent"/>
      </header>
      <AcademyMaintenanceBanner/>
      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 xl:px-9 xl:py-9">{children}</div>
    </main>
  </div>;
}

export function StudentPageHeader({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return <div className="mb-7">
    <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9b7a3e]">{eyebrow}</p>
    <h2 className="mt-2 text-3xl font-bold tracking-[-.035em] text-[#1c1c18] sm:text-[34px]">{title}</h2>
    {description && <p className="mt-2 max-w-2xl text-[13px] leading-6 text-[#77736b]">{description}</p>}
  </div>;
}

export function StudentPanel({ title, children }: { title?: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_5px_22px_rgba(30,27,20,.035)] md:p-6">{title && <h3 className="mb-4 text-[14px] font-bold tracking-tight text-[#25241f]">{title}</h3>}{children}</section>;
}

export function EmptyState({ title, description, href, action }: { title: string; description: string; href?: string; action?: string }) {
  return <div className="rounded-2xl border border-dashed border-[#d5cdbd] bg-white px-5 py-12 text-center shadow-[0_5px_22px_rgba(30,27,20,.025)]">
    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#f5f0e5] text-[#98763b]"><BookOpen size={21}/></div>
    <h3 className="mt-4 text-sm font-bold text-[#25241f]">{title}</h3>
    <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-[#858077]">{description}</p>
    {href && <Link href={href} className="mt-5 inline-flex rounded-lg bg-[#d7b66f] px-4 py-2.5 text-xs font-bold text-[#211b10] shadow-sm transition hover:bg-[#e2c783]">{action || "Continue"}</Link>}
  </div>;
}

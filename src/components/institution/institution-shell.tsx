"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  Activity, Building2, CalendarDays, ChevronRight, Sparkles, 
  FileBarChart2, GraduationCap, LayoutDashboard, Menu, MessageSquare,
  Network, Settings, ShieldCheck, Users, Wallet, X,
  type LucideIcon,
} from "lucide-react";
import { AcademyNotificationBell } from "@/components/notifications/AcademySignals";
import { PortalLogoutButton } from "@/components/auth/PortalLogoutButton";
import { SparkVerifiedBadge } from "@/components/verification/SparkVerifiedBadge";
import type { VerificationPublicState } from "@/lib/verification/types";

type NavItem = [string, string, LucideIcon];
const groups: { label: string; items: NavItem[] }[] = [
  { label: "Workspace", items: [
    ["overview", "Overview", LayoutDashboard],
    ["spark-ai", "Spark AI", Sparkles],
    ["organisation", "Organisation", Building2],
    ["departments", "Departments", Network],
  ]},
  { label: "People", items: [
    ["students", "Students", GraduationCap],
    ["staff", "Staff & instructors", Users],
  ]},
  { label: "Academic operations", items: [
    ["courses", "Courses", Activity],
    ["enrolments", "Enrolments", CalendarDays],
  ]},
  { label: "Business & insights", items: [
    ["finance", "Finance & billing", Wallet],
    ["reports", "Reports", FileBarChart2],
    ["communications", "Communications", MessageSquare],
  ]},
  { label: "Account", items: [
    ["settings", "Settings", Settings],
    ["verification", "Spark Verified", ShieldCheck],
  ]},
];

const titles = Object.fromEntries(groups.flatMap(group => group.items.map(([key, label]) => [key, label]))) as Record<string, string>;

type Props = {
  children: ReactNode;
  institutionId: string;
  institutionName: string;
  userName: string;
  userEmail: string;
  activeRole: string;
  currentView: string;
  visibleKeys: string[];
  canSwitch: boolean;
  verification?: VerificationPublicState | null;
};

export function InstitutionShell({
  children, institutionId, institutionName, userName, userEmail,
  activeRole, currentView, visibleKeys, canSwitch, verification,
}: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pageTitle = titles[currentView] ?? "Institution workspace";
  const initials = userName.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "I";
  const hrefFor = (key: string) => key === "overview"
    ? `/institution?institutionId=${encodeURIComponent(institutionId)}`
    : `/institution?view=${encodeURIComponent(key)}&institutionId=${encodeURIComponent(institutionId)}`;

  function Navigation({ mobile = false }: { mobile?: boolean }) {
    return <nav className="space-y-6">
      {groups.map(group => {
        const items = group.items.filter(([key]) => visibleKeys.includes(key));
        if (!items.length) return null;
        return <section key={group.label}>
          <p className="mb-2 px-3 text-[9px] font-extrabold uppercase tracking-[.2em] text-[#85817a]">{group.label}</p>
          <div className="space-y-1">
            {items.map(([key, label, Icon]) => {
              const selected = currentView === key;
              return <Link key={key} href={hrefFor(key)} onClick={() => mobile && setMobileOpen(false)}
                aria-current={selected ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-[11px] text-[12px] font-semibold transition-all ${selected ? "bg-[#d7b66f] text-[#171611] shadow-[0_7px_20px_rgba(215,182,111,.13)]" : "text-[#c4c0b8] hover:bg-white/[.07] hover:text-white"}`}>
                <Icon size={16} strokeWidth={selected ? 2.3 : 1.8}/>
                <span className="flex-1">{label}</span>
                {selected && <ChevronRight size={14}/>}
              </Link>;
            })}
          </div>
        </section>;
      })}
    </nav>;
  }

  return <div className="min-h-screen bg-[#f1f0ec] text-[#20201d]">
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[276px] flex-col border-r border-white/[.07] bg-[#151614] px-4 py-5 text-white lg:flex">
      <Link href={hrefFor("overview")} className="flex items-center gap-3 px-2 pb-6">
        <img src="/brand/academy-mark.svg" alt="" className="h-11 w-11"/>
        <span><span className="block text-[13px] font-black tracking-[.13em]">SPARK STACK</span><span className="mt-0.5 block text-[9px] font-bold tracking-[.3em] text-[#d7b66f]">ACADEMY</span></span>
      </Link>
      <div className="mx-2 mb-5 rounded-xl border border-white/[.08] bg-white/[.035] px-3 py-3">
        <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.55)]"/><span className="text-[9px] font-bold uppercase tracking-[.18em] text-[#c9c5bb]">Institution workspace</span></div>
        <p className="mt-2 truncate text-[12px] font-bold text-white">{institutionName}</p>
        <p className="mt-1 text-[10px] capitalize text-white/45">{activeRole.replaceAll("_", " ")}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1"><Navigation/></div>
      <div className="mt-5 rounded-xl border border-[#d7b66f]/20 bg-gradient-to-br from-[#2b281f] to-[#1c1d19] p-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#d7b66f]/15 text-[#e4c984]"><ShieldCheck size={16}/></div>
        <p className="mt-3 text-[11px] font-bold">One workspace. Your whole institution.</p>
        <p className="mt-1 text-[10px] leading-4 text-white/50">Manage people, learning and institutional operations in one place.</p>
      </div>
      <div className="flex gap-2 px-1 pt-4 pb-3">
        <Link href="/help-center" className="flex-1 rounded-lg border border-white/10 px-2 py-2 text-center text-[9px] font-semibold text-white/65 hover:bg-white/5">Help centre</Link>
        <Link href="/faq" className="flex-1 rounded-lg border border-white/10 px-2 py-2 text-center text-[9px] font-semibold text-white/65 hover:bg-white/5">FAQs</Link>
      </div>
      <div className="border-t border-white/10 px-1 pt-4">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#d7b66f]/15 text-[11px] font-extrabold text-[#e3c77f]">{initials}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-bold text-white">{userName}</span><span className="mt-0.5 block truncate text-[9px] text-white/45">{userEmail}</span></span>
        </div>
        <PortalLogoutButton/>
      </div>
    </aside>

    {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden">
      <button aria-label="Close institution navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm"/>
      <aside className="relative flex h-full w-[min(88vw,330px)] flex-col overflow-hidden border-r border-white/10 bg-[#151614] px-4 py-5 text-white shadow-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link href={hrefFor("overview")} onClick={() => setMobileOpen(false)} className="flex items-center gap-3"><img src="/brand/academy-mark.svg" alt="" className="h-10 w-10"/><span className="text-xs font-black tracking-widest">SPARK STACK<br/><span className="text-[9px] text-[#d7b66f]">INSTITUTION</span></span></Link>
          <button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="rounded-lg p-2 text-white/70 hover:bg-white/10"><X size={19}/></button>
        </div>
        <div className="mb-5 rounded-xl border border-white/10 bg-white/[.04] p-3"><p className="truncate text-xs font-bold">{institutionName}</p><p className="mt-1 text-[9px] capitalize text-white/45">{activeRole.replaceAll("_", " ")}</p></div>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1"><Navigation mobile/></div>
        <div className="mt-4 border-t border-white/10 pt-4"><PortalLogoutButton/></div>
      </aside>
    </div>}

    <main className="min-h-screen lg:pl-[276px]">
      <header className="sticky top-0 z-20 border-b border-[#e5e1d8] bg-[#fbfaf7]/95 shadow-[0_4px_20px_rgba(22,22,18,.035)] backdrop-blur-xl">
        <div className="flex h-[76px] items-center gap-3 px-4 sm:px-6 xl:px-9">
          <button onClick={() => setMobileOpen(true)} aria-label="Open institution navigation" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e7e2d8] bg-white text-[#292820] lg:hidden"><Menu size={19}/></button>
          <div className="min-w-0 flex-1">
            <p className="hidden text-[9px] font-extrabold uppercase tracking-[.22em] text-[#a08043] sm:block">Spark Stack Academy / Institution</p>
            <h1 className="truncate text-[15px] font-bold tracking-tight text-[#24231e] sm:mt-1 sm:text-[17px]">{pageTitle}</h1>
            <div className="hidden items-center gap-2 md:flex"><p className="truncate text-[9px] text-[#918b80]">{institutionName}</p>{verification&&<SparkVerifiedBadge verification={verification} size="sm"/>}</div>
          </div>
          {canSwitch && <Link href="/institution" className="hidden rounded-lg border border-[#e7e2d8] bg-white px-3 py-2 text-[10px] font-bold text-[#74603b] transition hover:border-[#d7b66f] sm:inline-flex">Switch workspace</Link>}
          <AcademyNotificationBell/>
          <div className="hidden items-center gap-2 rounded-xl border border-[#e7e2d8] bg-white py-1.5 pl-1.5 pr-3 sm:flex">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1a1b18] text-[10px] font-extrabold text-[#e3c77f]">{initials}</span>
            <span className="max-w-[145px]"><span className="block truncate text-[10px] font-bold text-[#292820]">{userName}</span><span className="block text-[9px] capitalize text-[#918b80]">{activeRole.replaceAll("_", " ")}</span></span>
          </div>
        </div>
        <div className="h-px bg-gradient-to-r from-transparent via-[#d7b66f]/50 to-transparent"/>
      </header>
      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 sm:py-8 xl:px-9 xl:py-9">
        {children}
        <footer className="mt-12 border-t border-[#e5e1d8] pt-5 text-[10px] tracking-wide text-[#99958b]">SPARK STACK ACADEMY · INSTITUTION OPERATIONS · KENYA</footer>
      </div>
    </main>
  </div>;
}

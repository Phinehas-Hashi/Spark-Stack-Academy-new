"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { signOut } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";

type NavigationItem = [href: string, label: string];
type NavigationGroup = { label: string; items: NavigationItem[] };

const groups: NavigationGroup[] = [
  {
    label: "Overview",
    items: [
      ["/founder", "Dashboard"],
      ["/founder/command-center", "Command Center"],
      ["/founder/control-tower", "Control Tower"],
      ["/founder/messages", "Messages"],
      ["/founder/reports", "Critical Reports"],
    ],
  },
  {
    label: "Intelligence",
    items: [
      ["/founder/spark-ai", "Spark AI"],
      ["/founder/analytics", "Platform Analytics"],
      ["/founder/revenue", "Revenue Intelligence"],
    ],
  },
  {
    label: "People & Learning",
    items: [
      ["/founder/students", "Students"],
      ["/founder/courses", "Course Management"],
      ["/founder/instructors", "Instructors"],
      ["/founder/instructor-admissions", "Instructor Admissions"],
      ["/founder/institutions", "Institutions"],
    ],
  },
  {
    label: "Trust & Governance",
    items: [
      ["/founder/verification", "Spark Verified"],
      ["/founder/admin-management", "Admin Management"],
      ["/founder/security", "Security & Audit"],
      ["/founder/system-health", "System Health"],
    ],
  },
  {
    label: "Finance & Commerce",
    items: [
      ["/founder/payments", "Payments & Reconciliation"],
      ["/founder/xdigitex-recovery", "XDigi Recovery Exceptions"],
      ["/founder/wallets/wallets", "Wallets & Payouts"],
      ["/founder/refunds", "Refund Management"],
      ["/founder/monetization", "Monetization"],
      ["/founder/marketplace", "Marketplace & Pricing"],
      ["/founder/marketplace-products", "Product Management"],
      ["/founder/premium-management", "Premium Pricing"],
      ["/founder/institution-billing", "Institution Billing"],
    ],
  },
  {
    label: "Platform & Brand",
    items: [
      ["/founder/academy-profile", "Academy Setup"],
      ["/founder/platform-settings", "Platform Controls"],
      ["/founder/announcements", "Announcements"],
      ["/founder/notifications", "Notifications"],
      ["/founder/settings", "Founder Settings"],
      ["/help-center", "Help Center"],
      ["/faq", "FAQs"],
    ],
  },
];

export function FounderNavigation({
  name,
  email,
  sparkVerifiedEnabled = false,
}: {
  name: string;
  email: string;
  sparkVerifiedEnabled?: boolean;
}) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      const { auth } = getFirebaseClient();
      await signOut(auth);
      const init = await fetch("/api/auth/session", { credentials: "same-origin" });
      const data = (await init.json()) as { csrfToken: string };
      await fetch("/api/auth/session", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "X-CSRF-Token": data.csrfToken },
      });
      router.replace("/admin-login");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        ([href]) => sparkVerifiedEnabled || href !== "/founder/verification",
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="fixed left-4 top-4 z-50 rounded-lg border border-[#e8dfcd] bg-white p-3 text-sm font-bold text-[#3b3428] shadow-sm lg:hidden"
        aria-label="Toggle founder navigation"
        aria-expanded={open}
      >
        ☰
      </button>
      {open && (
        <button
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}
      <aside
        className={
          (open ? "translate-x-0" : "-translate-x-full") +
          " fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-[#292a2c] bg-[#171819] text-white transition-transform lg:translate-x-0"
        }
      >
        <div className="border-b border-white/10 px-6 py-6">
          <Link href="/founder" className="flex items-center gap-3" onClick={() => setOpen(false)}>
            <img src="/brand/academy-mark.svg" alt="" className="h-10 w-10" />
            <span className="text-sm font-black tracking-[.15em]">
              SPARK STACK <span className="text-[#dfc17e]">FOUNDER OS</span>
            </span>
          </Link>
          <p className="mt-2 text-[10px] uppercase tracking-[.2em] text-white/40">
            Executive workspace
          </p>
        </div>

        <nav aria-label="Founder navigation" className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
          {visibleGroups.map((group) => {
            const containsActivePage = group.items.some(([href]) =>
              href === "/founder"
                ? path === "/founder" || path === "/founder/dashboard"
                : path === href || path.startsWith(href + "/"),
            );
            return (
              <details key={group.label} open={containsActivePage} aria-label={group.label + " navigation group"} className="group/nav-section">
                <summary className="mb-2 flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 text-[9px] font-extrabold uppercase tracking-[.22em] text-[#c7a96e] hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                  <span>{group.label}</span>
                  <span aria-hidden="true" className="text-[11px] text-white/45 transition-transform group-open/nav-section:rotate-90">›</span>
                </summary>
                <div className="space-y-1 pb-1">
                  {group.items.map(([href, label]) => {
                    const active =
                      href === "/founder"
                        ? path === "/founder" || path === "/founder/dashboard"
                        : path === href || path.startsWith(href + "/");
                    return (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={
                          "flex items-center rounded-lg border-l-2 px-3 py-2.5 text-[12px] font-medium transition " +
                          (active
                            ? "border-[#c9a45c] bg-[#c9a45c]/10 text-[#f1d99f]"
                            : "border-transparent text-white/65 hover:bg-white/5 hover:text-white")
                        }
                      >
                        {label}
                      </Link>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-4 flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-[#d8bd80] text-sm font-bold text-[#201b11]">
              {(name || "F").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold">{name || "Founder"}</p>
              <p className="truncate text-[10px] text-white/45">{email}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={logout}
            className="w-full rounded-lg border border-white/10 px-3 py-2.5 text-left text-xs font-semibold text-white/65 hover:bg-white/5 disabled:opacity-50"
          >
            {busy ? "Signing out…" : "Sign out securely"}
          </button>
        </div>
      </aside>
    </>
  );
}

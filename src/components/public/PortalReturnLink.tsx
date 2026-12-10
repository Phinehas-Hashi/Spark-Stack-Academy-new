"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, LayoutDashboard } from "lucide-react";

export function PortalReturnLink() {
  const [destination, setDestination] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    async function resolvePortal() {
      const standard = await fetch("/api/auth/destination", { credentials: "same-origin", cache: "no-store" });
      if (!standard.ok) return null;
      const result = await standard.json() as { redirectTo?: string };
      if (result.redirectTo === "/admin-login?notice=private") {
        const staff = await fetch("/api/auth/destination?private=1", { credentials: "same-origin", cache: "no-store" });
        if (!staff.ok) return null;
        const privateResult = await staff.json() as { redirectTo?: string };
        return privateResult.redirectTo || null;
      }
      return result.redirectTo || null;
    }
    resolvePortal()
      .then((result) => { if (active) setDestination(result); })
      .catch(() => { if (active) setDestination(null); })
      .finally(() => { if (active) setChecked(true); });
    return () => { active = false; };
  }, []);

  if (!checked) return null;

  return destination ? (
    <Link href={destination} className="inline-flex items-center gap-2 text-[11px] font-bold text-[#8b6a36] transition hover:text-[#5f4827]">
      <LayoutDashboard size={14}/> Return to your portal
    </Link>
  ) : (
    <Link href="/login" className="inline-flex items-center gap-2 text-[11px] font-bold text-[#8b6a36] transition hover:text-[#5f4827]">
      Sign in <ArrowUpRight size={14}/>
    </Link>
  );
}

import "server-only";
import type { ReactNode } from "react";
import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

type Portal = "student" | "instructor" | "admin" | "founder" | "institution";

function LockedAcademyDoor({ title, message, endsAt, security = false }: {
  title: string; message: string; endsAt?: string; security?: boolean;
}) {
  const restoration = endsAt
    ? new Intl.DateTimeFormat("en-KE", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Nairobi",
      }).format(new Date(endsAt)) + " EAT"
    : null;

  return (
    <main className="ssa-locked-screen">
      <section className="ssa-locked-card" aria-labelledby="ssa-lock-title">
        <div className="ssa-locked-door" aria-hidden="true">
          <div className="ssa-locked-door-panel"><span className="ssa-locked-emblem">S</span><span className="ssa-locked-handle" /></div>
          <span className="ssa-locked-bolt ssa-locked-bolt-top" />
          <span className="ssa-locked-bolt ssa-locked-bolt-bottom" />
        </div>
        <p className="ssa-locked-kicker">SPARK STACK INTERNATIONAL TECH FIRM</p>
        <p className="ssa-locked-label">{security ? "PROTECTIVE ACCESS LOCK" : "OFFICIAL ACADEMY NOTICE"}</p>
        <h1 id="ssa-lock-title">{title}</h1>
        <p className="ssa-locked-message">{message}</p>
        {restoration && <p className="ssa-locked-restoration">EXPECTED RESTORATION · {restoration}</p>}
        <p className="ssa-locked-foot">SPARK STACK ACADEMY <span>•</span> LEARN. CONNECT. BUILD. WORK. PAY. LAUNCH.</p>
        <Link href="/notifications" className="ssa-locked-link">View Academy updates</Link>
      </section>
    </main>
  );
}

export async function PortalMaintenanceGate({
  portal, role, children,
}: { portal: Portal; role: string; children: ReactNode }) {
  if (role === "founder") return children;

  try {
    const now = new Date().toISOString();
    const db = createSupabaseAdminClient();
    const { data, error } = await db
      .from("maintenance_windows")
      .select("id,title,description,mode,starts_at,ends_at,scope,target_portals")
      .in("status", ["scheduled", "active"])
      .eq("mode", "maintenance")
      .lte("starts_at", now)
      .gt("ends_at", now)
      .order("starts_at", { ascending: true })
      .limit(50);

    if (error) throw error;
    const event = (data ?? []).find((item) =>
      item.scope === "platform" ||
      (item.scope === "portals" && (item.target_portals ?? []).includes(portal))
    );
    if (!event) return children;

    return <LockedAcademyDoor
      title={event.title}
      message={event.description || "This portal is temporarily closed while scheduled maintenance is in progress."}
      endsAt={event.ends_at}
    />;
  } catch (error) {
    console.error("Portal maintenance gate failed closed:", error);
    return <LockedAcademyDoor
      title="Portal access temporarily secured"
      message="The Academy access-control service could not be reached. This portal has been locked temporarily to protect Academy accounts and data. Please check Academy updates shortly."
      security
    />;
  }
}

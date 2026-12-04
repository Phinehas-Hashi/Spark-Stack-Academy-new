import type { ReactNode } from "react";

/**
 * Re-mounts on App Router navigation to provide a restrained, consistent
 * page-entry transition across public pages and all authenticated portals.
 * Opacity-only motion avoids creating a transformed containing block for
 * fixed portal navigation and overlays.
 */
export default function AcademyRouteTemplate({ children }: { children: ReactNode }) {
  return <div className="ssa-route-transition">{children}</div>;
}

import { BadgeCheck } from "lucide-react";
import {
  isSparkVerifiedActive,
  isSparkVerifiedPlusActive,
  type VerificationPublicState,
} from "@/lib/verification/types";

type SparkVerifiedBadgeProps = {
  verification: VerificationPublicState;
  size?: "sm" | "md";
  showRole?: boolean;
  showPlus?: boolean;
  className?: string;
};

const ROLE_LABEL: Record<VerificationPublicState["role"], string> = {
  founder: "Founder",
  admin: "Administrator",
  institution: "Institution",
  instructor: "Instructor",
  student: "Student",
};

export function SparkVerifiedBadge({
  verification,
  size = "sm",
  showRole = false,
  showPlus = true,
  className = "",
}: SparkVerifiedBadgeProps) {
  if (!isSparkVerifiedActive(verification)) return null;
  const plusActive = showPlus && isSparkVerifiedPlusActive(verification);
  const label = showRole ? `Spark Verified ${ROLE_LABEL[verification.role]}` : "Spark Verified";
  const sizing = size === "md" ? "gap-1.5 px-3 py-1.5 text-[11px]" : "gap-1 px-2 py-1 text-[10px]";
  return (
    <span
      role="img"
      aria-label={plusActive ? `${label}, Verified Plus` : label}
      title={plusActive ? `${label} · Verified Plus` : label}
      className={`inline-flex max-w-full items-center rounded-full border border-[#6da7e8]/40 bg-[#eaf3ff] font-semibold leading-none tracking-[.01em] text-[#2466aa] ${sizing} ${className}`}
    >
      <BadgeCheck aria-hidden="true" size={size === "md" ? 15 : 13} strokeWidth={2.4} />
      <span className="whitespace-nowrap">{label}</span>
      {plusActive && <span className="ml-0.5 rounded-full border border-[#b18c4e]/35 bg-[#fbf5e8] px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-[.12em] text-[#896a35]">Plus</span>}
    </span>
  );
}

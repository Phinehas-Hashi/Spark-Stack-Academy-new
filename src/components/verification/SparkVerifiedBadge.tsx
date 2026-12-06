import {
  BookOpenCheck,
  Building2,
  Crown,
  GraduationCap,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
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

const ROLE_PRESENTATION: Record<
  VerificationPublicState["role"],
  { label: string; icon: LucideIcon; classes: string }
> = {
  founder: {
    label: "Founder",
    icon: Crown,
    classes: "border-[#d7b96f]/45 bg-[#292315] text-[#e6ca87]",
  },
  admin: {
    label: "Administrator",
    icon: ShieldCheck,
    classes: "border-[#aebed1]/45 bg-[#202a37] text-[#c8d8eb]",
  },
  institution: {
    label: "Institution",
    icon: Building2,
    classes: "border-[#d7b96f]/45 bg-[#302719] text-[#e6ca87]",
  },
  instructor: {
    label: "Instructor",
    icon: GraduationCap,
    classes: "border-[#8eb6e8]/45 bg-[#1d2c40] text-[#b8d5f5]",
  },
  student: {
    label: "Student",
    icon: BookOpenCheck,
    classes: "border-[#83c7a0]/45 bg-[#1d3027] text-[#a9dfbd]",
  },
};

export function SparkVerifiedBadge({
  verification,
  size = "sm",
  showRole = false,
  showPlus = true,
  className = "",
}: SparkVerifiedBadgeProps) {
  if (!isSparkVerifiedActive(verification)) return null;

  const presentation = ROLE_PRESENTATION[verification.role];
  const Icon = presentation.icon;
  const plusActive = showPlus && isSparkVerifiedPlusActive(verification);
  const sizing = size === "md"
    ? "gap-1.5 px-3 py-1.5 text-[11px]"
    : "gap-1 px-2 py-1 text-[10px]";

  const label = showRole
    ? `Spark Verified ${presentation.label}`
    : "Spark Verified";

  return (
    <span
      role="img"
      aria-label={plusActive ? `${label}, Verified Plus` : label}
      title={plusActive ? `${label} · Verified Plus` : label}
      className={`inline-flex max-w-full items-center rounded-full border font-semibold leading-none tracking-[.01em] ${presentation.classes} ${sizing} ${className}`}
    >
      <Icon aria-hidden="true" size={size === "md" ? 14 : 12} strokeWidth={2.2} />
      <span className="whitespace-nowrap">{label}</span>
      {plusActive && (
        <span className="ml-0.5 rounded-full border border-current/30 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-[.12em]">
          Plus
        </span>
      )}
    </span>
  );
}

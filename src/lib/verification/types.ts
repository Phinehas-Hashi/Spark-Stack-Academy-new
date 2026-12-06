export type SparkVerifiedRole =
  | "founder"
  | "admin"
  | "institution"
  | "instructor"
  | "student";

export type VerificationStatus =
  | "unverified"
  | "pending"
  | "verified"
  | "rejected"
  | "suspended"
  | "expired";

export type VerificationLevel = "basic" | "plus";

export type VerificationReviewDecision =
  | "approved"
  | "rejected"
  | "more_information_required"
  | "suspended"
  | "reinstated";

export type VerificationSubjectType = "profile" | "institution";

export type VerificationPublicState = {
  role: SparkVerifiedRole;
  status: VerificationStatus;
  /** ISO timestamp for the end of the annual Basic Verified period. */
  basicExpiresAt: string | null;
  /** ISO timestamp for the end of the separately managed Plus subscription. */
  plusExpiresAt?: string | null;
  /** True only for Founder/Admin assignments created by an authorised internal process. */
  internallyAssigned?: boolean;
};

const INTERNAL_ROLES: SparkVerifiedRole[] = ["founder", "admin"];
const PLUS_ELIGIBLE_ROLES: SparkVerifiedRole[] = ["institution", "instructor", "student"];

function isFutureDate(value: string | null | undefined, now: number): boolean {
  if (!value) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp > now;
}

/**
 * Public badge visibility is intentionally fail-closed.
 * Internal Founder/Admin assignments are not subject to the annual applicant renewal cycle.
 */
export function isSparkVerifiedActive(
  state: VerificationPublicState,
  now = Date.now(),
): boolean {
  if (state.status !== "verified") return false;

  if (INTERNAL_ROLES.includes(state.role)) {
    return state.internallyAssigned === true;
  }

  return isFutureDate(state.basicExpiresAt, now);
}

/**
 * Plus is an entitlement layered on top of Basic Verified, never a replacement for it.
 */
export function isSparkVerifiedPlusActive(
  state: VerificationPublicState,
  now = Date.now(),
): boolean {
  return (
    isSparkVerifiedActive(state, now) &&
    PLUS_ELIGIBLE_ROLES.includes(state.role) &&
    isFutureDate(state.plusExpiresAt, now)
  );
}

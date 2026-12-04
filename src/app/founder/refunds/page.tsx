import { FounderSettlementDesk } from "@/components/founder/FounderSettlementDesk";
import { requireAcademyRole } from "@/lib/auth/require-user";
export const dynamic = "force-dynamic";
export default async function FounderRefundsPage() {
  await requireAcademyRole(["founder"], "/admin-login");
  return <FounderSettlementDesk mode="refunds" />;
}

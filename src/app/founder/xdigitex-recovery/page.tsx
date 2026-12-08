import { requireAcademyRole } from "@/lib/auth/require-user";
import { FounderXdigitexRecoveryDesk } from "@/components/founder/FounderXdigitexRecoveryDesk";

export const dynamic = "force-dynamic";

export default async function FounderXdigitexRecoveryPage() {
  await requireAcademyRole(["founder"], "/admin-login");
  return <FounderXdigitexRecoveryDesk />;
}

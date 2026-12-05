import { requireAcademyRole } from "@/lib/auth/require-user";
import FounderDigitalProductManager from "@/components/founder/FounderDigitalProductManager";

export const dynamic = "force-dynamic";

export default async function FounderMarketplaceProductsPage() {
  await requireAcademyRole(["founder"], "/admin-login");
  return <FounderDigitalProductManager />;
}

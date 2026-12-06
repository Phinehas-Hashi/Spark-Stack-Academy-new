import { requireAcademyRole } from "@/lib/auth/require-user";
import { FounderShell } from "@/components/founder/FounderShell";
import { PortalMaintenanceGate } from "@/components/maintenance/PortalMaintenanceGate";
import { AcademySignalsProvider } from "@/components/notifications/AcademySignals";
import { getProfileSparkVerification } from "@/lib/verification/read";
export default async function FounderLayout({children}:{children:React.ReactNode}){const {profile}=await requireAcademyRole(["founder"],"/admin-login");const verification=await getProfileSparkVerification(profile.id,profile.role);return <AcademySignalsProvider><PortalMaintenanceGate portal="founder" role={profile.role}><FounderShell name={profile.full_name||"Founder"} email={profile.email} verification={verification}>{children}</FounderShell></PortalMaintenanceGate></AcademySignalsProvider>}

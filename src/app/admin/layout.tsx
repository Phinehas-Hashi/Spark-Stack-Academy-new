import { requireAcademyRole } from "@/lib/auth/require-user";
import { AdminShell } from "@/components/admin/AdminShell";
import { PortalMaintenanceGate } from "@/components/maintenance/PortalMaintenanceGate";
import { AcademyServiceGate, AcademySignalsProvider } from "@/components/notifications/AcademySignals";
import { getProfileSparkVerification } from "@/lib/verification/read";
export default async function AdminLayout({children}:{children:React.ReactNode}){const{profile}=await requireAcademyRole(["admin"],"/admin-login");const verification=await getProfileSparkVerification(profile.id,profile.role);return <AcademySignalsProvider><PortalMaintenanceGate portal="admin" role={profile.role}><AcademyServiceGate portal="admin"><AdminShell name={profile.full_name||"Academy administrator"} email={profile.email} verification={verification}>{children}</AdminShell></AcademyServiceGate></PortalMaintenanceGate></AcademySignalsProvider>}

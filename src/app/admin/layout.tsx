import { requireAcademyRole } from "@/lib/auth/require-user";
import { AdminShell } from "@/components/admin/AdminShell";
import { PortalMaintenanceGate } from "@/components/maintenance/PortalMaintenanceGate";
import { AcademyServiceGate, AcademySignalsProvider } from "@/components/notifications/AcademySignals";
export default async function AdminLayout({children}:{children:React.ReactNode}){const{profile}=await requireAcademyRole(["admin"],"/admin-login");return <AcademySignalsProvider><PortalMaintenanceGate portal="admin" role={profile.role}><AcademyServiceGate portal="admin"><AdminShell name={profile.full_name||"Academy administrator"} email={profile.email}>{children}</AdminShell></AcademyServiceGate></PortalMaintenanceGate></AcademySignalsProvider>}

import { requireAcademyRole } from "@/lib/auth/require-user";
import { PortalMaintenanceGate } from "@/components/maintenance/PortalMaintenanceGate";
import { AcademyMaintenanceBanner, AcademyServiceGate, AcademySignalsProvider } from "@/components/notifications/AcademySignals";
export default async function InstitutionLayout({children}:{children:React.ReactNode}){const {profile}=await requireAcademyRole(["institution_owner","institution_staff"]);return <AcademySignalsProvider><PortalMaintenanceGate portal="institution" role={profile.role}><AcademyServiceGate portal="institution"><div className="min-h-screen bg-[#f6f5f1]"><AcademyMaintenanceBanner/>{children}</div></AcademyServiceGate></PortalMaintenanceGate></AcademySignalsProvider>}

import { requireAcademyRole } from "@/lib/auth/require-user";
import { InstructorShell } from "@/components/instructor/instructor-shell";
import { PortalMaintenanceGate } from "@/components/maintenance/PortalMaintenanceGate";
import { AcademyServiceGate, AcademySignalsProvider } from "@/components/notifications/AcademySignals";
export default async function InstructorLayout({children}:{children:React.ReactNode}){const {profile}=await requireAcademyRole(["instructor"]);return <AcademySignalsProvider><PortalMaintenanceGate portal="instructor" role={profile.role}><AcademyServiceGate portal="instructor"><InstructorShell name={profile.full_name} avatarUrl={profile.avatar_url}>{children}</InstructorShell></AcademyServiceGate></PortalMaintenanceGate></AcademySignalsProvider>}

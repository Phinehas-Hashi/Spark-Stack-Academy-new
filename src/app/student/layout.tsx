import { requireAcademyRole } from "@/lib/auth/require-user";
import { StudentShell } from "@/components/student/student-shell";
import { PortalMaintenanceGate } from "@/components/maintenance/PortalMaintenanceGate";
import { AcademyServiceGate, AcademySignalsProvider } from "@/components/notifications/AcademySignals";
export default async function StudentLayout({children}:{children:React.ReactNode}){const {profile}=await requireAcademyRole(["student"]);return <AcademySignalsProvider><PortalMaintenanceGate portal="student" role={profile.role}><AcademyServiceGate portal="student"><StudentShell name={profile.full_name} avatarUrl={profile.avatar_url}>{children}</StudentShell></AcademyServiceGate></PortalMaintenanceGate></AcademySignalsProvider>}

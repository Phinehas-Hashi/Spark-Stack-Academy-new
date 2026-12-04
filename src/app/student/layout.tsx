import { requireAcademyRole } from "@/lib/auth/require-user";
import { StudentShell } from "@/components/student/student-shell";
import { PortalMaintenanceGate } from "@/components/maintenance/PortalMaintenanceGate";
export default async function StudentLayout({children}:{children:React.ReactNode}){const {profile}=await requireAcademyRole(["student"]);return <PortalMaintenanceGate portal="student" role={profile.role}><StudentShell name={profile.full_name} avatarUrl={profile.avatar_url}>{children}</StudentShell></PortalMaintenanceGate>}

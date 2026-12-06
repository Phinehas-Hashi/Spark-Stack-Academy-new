import { requireAcademyRole } from "@/lib/auth/require-user";
import { StudentShell } from "@/components/student/student-shell";
import { PortalMaintenanceGate } from "@/components/maintenance/PortalMaintenanceGate";
import { AcademyServiceGate, AcademySignalsProvider } from "@/components/notifications/AcademySignals";
import { getProfileSparkVerification } from "@/lib/verification/read";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
export default async function StudentLayout({children}:{children:React.ReactNode}){const {profile}=await requireAcademyRole(["student"]);const verification=await getProfileSparkVerification(profile.id,profile.role);return <AcademySignalsProvider><PortalMaintenanceGate portal="student" role={profile.role}><AcademyServiceGate portal="student"><StudentShell name={profile.full_name} avatarUrl={profile.avatar_url} verification={verification} sparkVerifiedEnabled={isSparkVerifiedEnabled()}>{children}</StudentShell></AcademyServiceGate></PortalMaintenanceGate></AcademySignalsProvider>}

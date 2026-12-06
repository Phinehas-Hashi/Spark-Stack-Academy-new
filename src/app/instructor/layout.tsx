import { requireAcademyRole } from "@/lib/auth/require-user";
import { InstructorShell } from "@/components/instructor/instructor-shell";
import { PortalMaintenanceGate } from "@/components/maintenance/PortalMaintenanceGate";
import { AcademyServiceGate, AcademySignalsProvider } from "@/components/notifications/AcademySignals";
import { getProfileSparkVerification } from "@/lib/verification/read";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
export default async function InstructorLayout({children}:{children:React.ReactNode}){const {profile}=await requireAcademyRole(["instructor"]);const verification=await getProfileSparkVerification(profile.id,profile.role);return <AcademySignalsProvider><PortalMaintenanceGate portal="instructor" role={profile.role}><AcademyServiceGate portal="instructor"><InstructorShell name={profile.full_name} avatarUrl={profile.avatar_url} verification={verification} sparkVerifiedEnabled={isSparkVerifiedEnabled()}>{children}</InstructorShell></AcademyServiceGate></PortalMaintenanceGate></AcademySignalsProvider>}

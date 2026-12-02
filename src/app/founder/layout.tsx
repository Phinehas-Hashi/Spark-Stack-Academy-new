import { requireAcademyRole } from "@/lib/auth/require-user";
import { FounderShell } from "@/components/founder/FounderShell";
export default async function FounderLayout({children}:{children:React.ReactNode}){const {profile}=await requireAcademyRole(["founder"],"/admin-login");return <FounderShell name={profile.full_name||"Founder"} email={profile.email}>{children}</FounderShell>}

import { requireAcademyRole } from "@/lib/auth/require-user";
import { AdminShell } from "@/components/admin/AdminShell";
export default async function AdminLayout({children}:{children:React.ReactNode}){const{profile}=await requireAcademyRole(["admin"],"/admin-login");return <AdminShell name={profile.full_name||"Academy administrator"} email={profile.email}>{children}</AdminShell>}

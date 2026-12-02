import { requireAcademyRole } from "@/lib/auth/require-user";
export default async function InstitutionLayout({children}:{children:React.ReactNode}){await requireAcademyRole(["institution_owner","institution_staff"]);return <div className="min-h-screen bg-[#f7f7f5]">{children}</div>}

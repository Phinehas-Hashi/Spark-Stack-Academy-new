import { requireAcademyRole } from "@/lib/auth/require-user";
export default async function StudentLayout({children}:{children:React.ReactNode}){await requireAcademyRole(["student"]);return <div className="min-h-screen bg-[#f7f7f5]">{children}</div>}

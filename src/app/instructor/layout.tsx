import { requireAcademyRole } from "@/lib/auth/require-user";
export default async function InstructorLayout({children}:{children:React.ReactNode}){await requireAcademyRole(["instructor"]);return <div className="min-h-screen bg-[#f7f7f5]">{children}</div>}

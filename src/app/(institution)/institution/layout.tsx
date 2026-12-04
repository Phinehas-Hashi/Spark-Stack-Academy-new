import { requireAcademyRole } from "@/lib/auth/require-user";
import { AcademyNotificationBell, AcademyMaintenanceBanner } from "@/components/notifications/AcademySignals";
export default async function InstitutionLayout({children}:{children:React.ReactNode}){await requireAcademyRole(["institution_owner","institution_staff"]);return <div className="min-h-screen bg-[#f7f7f5]"><div className="flex justify-end border-b border-[#e9e4da] bg-white px-5 py-2"><AcademyNotificationBell/></div><AcademyMaintenanceBanner portal="institution"/>{children}</div>}

import { requireAcademyRole } from "@/lib/auth/require-user";
import { AcademyNotificationCenter, AcademySignalsProvider } from "@/components/notifications/AcademySignals";
export const dynamic="force-dynamic";
export default async function NotificationsPage(){await requireAcademyRole(["student","instructor","admin","founder","institution_owner","institution_staff"]);return <AcademySignalsProvider><div className="min-h-screen bg-[#f6f5f1] px-4 py-8 sm:px-7"><div className="mx-auto max-w-4xl"><AcademyNotificationCenter/></div></div></AcademySignalsProvider>}

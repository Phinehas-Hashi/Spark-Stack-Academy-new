import type { Metadata } from "next";
import "./globals.css";
import "./academy-ceremony.css";
import { AcademyOpeningCeremony } from "@/components/brand/AcademyOpeningCeremony";
export const metadata: Metadata = {
 title: { default: "Spark Stack Academy", template: "%s | Spark Stack Academy" },
 description: "A connected learning ecosystem for learners, educators and institutions. Learn. Connect. Build. Work. Pay. Launch.",
 applicationName: "Spark Stack Academy",
 icons: { icon: "/brand/academy-mark.svg", shortcut: "/brand/academy-mark.svg" },
 openGraph: { title: "Spark Stack Academy", description: "Education built for what comes next.", type: "website", siteName: "Spark Stack Academy" },
};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}<AcademyOpeningCeremony /></body></html>}

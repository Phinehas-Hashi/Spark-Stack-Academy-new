import type { Metadata } from "next";
import "./globals.css";
import "./academy-ceremony.css";
import { AcademyOpeningCeremony } from "@/components/brand/AcademyOpeningCeremony";
import { CookieNotice } from "@/components/brand/CookieNotice";

const siteUrl=(process.env.NEXT_PUBLIC_SITE_URL||"https://spark-stack-academy-new-emv9.vercel.app").replace(/\/$/,"");
export const metadata: Metadata = {
 metadataBase:new URL(siteUrl),
 title:{default:"Spark Stack Academy | Online Courses, Skills & Professional Learning",template:"%s | Spark Stack Academy"},
 description:"Discover online courses, practical skills training, assessments and certificates with Spark Stack Academy. Learn, teach and grow with a connected learning platform for individuals and institutions.",
 applicationName:"Spark Stack Academy",
 keywords:["Spark Stack Academy","online learning Kenya","online courses Kenya","professional skills training","digital learning platform","instructor-led courses","institution learning management"],
 alternates:{canonical:"/"},
 icons:{icon:"/brand/academy-mark.svg",shortcut:"/brand/academy-mark.svg"},
 openGraph:{title:"Spark Stack Academy",description:"Online learning, practical skills and connected education for learners, instructors and institutions.",type:"website",siteName:"Spark Stack Academy",url:siteUrl,locale:"en_KE"},
 twitter:{card:"summary_large_image",title:"Spark Stack Academy",description:"Learn. Connect. Build. Work. Pay. Launch."},
 robots:{index:true,follow:true,googleBot:{index:true,follow:true,"max-image-preview":"large","max-snippet":-1,"max-video-preview":-1}},
};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en-KE"><body>{children}<AcademyOpeningCeremony/><CookieNotice/></body></html>}

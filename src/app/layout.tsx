import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: { default: "Spark Stack Academy", template: "%s | Spark Stack Academy" }, description: "Learn. Connect. Build. Work. Pay. Launch." };
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}

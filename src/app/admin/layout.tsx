import Link from "next/link";
import { requireAcademyRole } from "@/lib/auth/require-user";
export default async function AdminLayout({children}:{children:React.ReactNode}){await requireAcademyRole(["admin"],"/admin-login");return <div className="min-h-screen bg-[#f7f7f5]"><header className="flex h-16 items-center justify-between border-b border-[#e7e4dc] bg-white px-6"><Link href="/" className="text-xs font-black tracking-[.16em]">SPARK STACK <span className="text-[#a78345]">ADMIN</span></Link><span className="text-[11px] text-[#777]">Restricted workspace</span></header>{children}</div>}

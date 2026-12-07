"use client";
import Link from "next/link";
import { usePathname,useRouter } from "next/navigation";
import { useState } from "react";
import { signOut } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase/client";

const groups=[
 {label:"Overview",items:[["/admin","Dashboard"],["/admin/spark-ai","Spark AI"],["/admin/courses","Course moderation"]]},
 {label:"People",items:[["/admin/instructors","Instructor admissions"],["/admin/students","Students"],["/admin/institutions","Institutions"]]},
 {label:"Academy operations",items:[["/admin/enrollments","Enrollments"],["/admin/payments","Payments & payouts"],["/admin/support","Support desk"],["/admin/announcements","Announcements"]]},
 {label:"Governance",items:[["/admin/reports","Reports & analytics"],["/admin/audit","Audit trail"],["/admin/settings","Workspace settings"],["/help-center","Help Center"],["/faq","FAQs"]]}
];
export function AdminNavigation({name,email}:{name:string;email:string}){
 const path=usePathname();const router=useRouter();const[open,setOpen]=useState(false);const[busy,setBusy]=useState(false);
 async function logout(){setBusy(true);try{const{auth}=getFirebaseClient();await signOut(auth);const init=await fetch("/api/auth/session",{credentials:"same-origin"});const data=await init.json() as {csrfToken:string};await fetch("/api/auth/session",{method:"DELETE",credentials:"same-origin",headers:{"X-CSRF-Token":data.csrfToken}});router.replace("/admin-login");router.refresh()}finally{setBusy(false)}}
 return <><button type="button" onClick={()=>setOpen(!open)} className="fixed left-4 top-4 z-[60] rounded-xl border border-white/10 bg-[#191a1b] px-3 py-2.5 text-sm text-white shadow-lg lg:hidden" aria-label="Toggle admin navigation">☰</button>{open&&<button aria-label="Close navigation" onClick={()=>setOpen(false)} className="fixed inset-0 z-40 bg-black/50 lg:hidden"/>}<aside className={(open?"translate-x-0":"-translate-x-full")+" fixed inset-y-0 left-0 z-50 flex w-[276px] flex-col border-r border-white/10 bg-[#17191a] text-white transition-transform duration-200 lg:translate-x-0"}>
 <div className="border-b border-white/10 px-6 py-6"><Link href="/admin" className="flex items-center gap-3"><img src="/brand/academy-mark.svg" alt="" className="h-10 w-10"/><span className="text-sm font-black tracking-[.14em]">SPARK STACK <span className="text-[#dfc17e]">ADMIN</span></span></Link><p className="mt-2 text-[9px] font-bold uppercase tracking-[.22em] text-white/40">Academy operations</p></div>
 <nav className="flex-1 space-y-6 overflow-y-auto px-4 py-5">{groups.map(group=><section key={group.label}><p className="mb-2 px-3 text-[9px] font-extrabold uppercase tracking-[.2em] text-[#c7a96e]">{group.label}</p><div className="space-y-1">{group.items.map(([href,label])=>{const active=href==="/admin"?path==="/admin":path===href||path.startsWith(href+"/");return <Link key={href} href={href} onClick={()=>setOpen(false)} className={"flex items-center rounded-lg px-3 py-2.5 text-[11px] font-semibold transition "+(active?"border border-[#c9a45c]/25 bg-[#c9a45c]/10 text-[#f1d99f]":"text-white/65 hover:bg-white/5 hover:text-white")}>{label}{active&&<span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#dfc17e]"/>}</Link>})}</div></section>)}</nav>
 <div className="border-t border-white/10 p-4"><div className="mb-3 flex items-center gap-3 rounded-xl bg-white/5 p-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#d8bd80] text-sm font-bold text-[#201b11]">{(name||"A").slice(0,1).toUpperCase()}</div><div className="min-w-0"><p className="truncate text-xs font-bold">{name||"Academy administrator"}</p><p className="truncate text-[10px] text-white/45">{email}</p></div></div><button type="button" disabled={busy} onClick={logout} className="w-full rounded-lg border border-white/10 px-3 py-2.5 text-left text-[11px] font-semibold text-white/65 hover:bg-white/5 disabled:opacity-50">{busy?"Signing out…":"Sign out securely"}</button></div>
 </aside></>
}

import "server-only";
import type { ReactNode } from "react";
import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export async function PortalMaintenanceGate({portal,role,children}:{portal:"student"|"instructor"|"admin"|"founder"|"institution";role:string;children:ReactNode}){
 if(role==="founder")return children;
 const now=new Date().toISOString(),db=createSupabaseAdminClient();
 const {data,error}=await db.from("maintenance_windows").select("id,title,description,mode,starts_at,ends_at,scope,target_portals").in("status",["scheduled","active"]).eq("mode","maintenance").lte("starts_at",now).gt("ends_at",now).order("starts_at",{ascending:true}).limit(50);
 if(error){console.error("Portal maintenance gate lookup failed:",error.message);return children;}
 const event=(data??[]).find(x=>x.scope==="platform"||(x.scope==="portals"&&(x.target_portals??[]).includes(portal)));
 if(!event)return children;
 return <main className="flex min-h-[70vh] items-center justify-center bg-[#f6f5f1] px-5 py-16"><section className="w-full max-w-xl rounded-3xl border border-[#e8ddc8] bg-white p-8 text-center shadow-[0_20px_70px_rgba(35,30,20,.07)]"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f8f1e3] text-[#98763c]"><span className="text-2xl">⏳</span></div><p className="mt-5 text-[10px] font-extrabold uppercase tracking-[.2em] text-[#98763c]">Spark Stack Academy · Maintenance</p><h1 className="mt-3 text-2xl font-bold tracking-tight text-[#25241f]">{event.title}</h1><p className="mt-3 text-sm leading-6 text-[#77736b]">{event.description||"This portal is temporarily unavailable while scheduled maintenance is in progress."}</p><p className="mt-5 rounded-xl bg-[#fbf8f0] px-4 py-3 text-xs font-semibold text-[#806b45]">Expected restoration: {new Intl.DateTimeFormat("en-KE",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Nairobi"}).format(new Date(event.ends_at))} EAT</p><Link href="/notifications" className="mt-6 inline-flex rounded-xl bg-[#24241f] px-5 py-3 text-xs font-bold text-white">View Academy updates</Link></section></main>;
}

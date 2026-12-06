"use client";

import { useMemo, useState } from "react";
import { InstitutionCsvExport } from "@/components/institution/InstitutionCsvExport";

type MemberRow = { name: string; email: string; role: string; status: string; joined: string };
export function InstitutionMemberDirectory({ rows, scope }: { rows: MemberRow[]; scope: "students" | "staff" }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [role, setRole] = useState("all");
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter(row =>
      (!query || row.name.toLowerCase().includes(query) || row.email.toLowerCase().includes(query)) &&
      (status === "all" || row.status === status) &&
      (role === "all" || row.role === role)
    );
  }, [rows, search, status, role]);
  const roles = [...new Set(rows.map(row => row.role))].sort();
  return <section className="overflow-hidden rounded-2xl border border-[#e9e4da] bg-white">
    <div className="border-b border-[#eeeae2] bg-[#fbfaf7] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#9b783d]">Institution directory</p>
          <h2 className="mt-1 text-sm font-semibold text-[#292a25]">{scope === "students" ? "Learner register" : "Workforce register"}</h2></div>
        <InstitutionCsvExport filename={`institution-${scope}-directory`} headers={["Name","Email","Institution role","Membership status","Joined"]} rows={filtered.map(row=>[row.name,row.email,row.role,row.status,row.joined])}/>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_170px_190px]">
        <input type="search" value={search} onChange={event=>setSearch(event.target.value)}
          placeholder="Search by name or email" aria-label="Search institution members"
          className="h-10 min-w-0 rounded-lg border border-[#e5dfd3] bg-white px-3 text-xs outline-none focus:border-[#b28c4d]"/>
        <select value={status} onChange={event=>setStatus(event.target.value)} aria-label="Filter by membership status"
          className="h-10 rounded-lg border border-[#e5dfd3] bg-white px-3 text-xs text-[#575349]">
          <option value="all">All statuses</option><option value="active">Active</option>
          <option value="invited">Invited</option><option value="suspended">Suspended</option><option value="removed">Removed</option>
        </select>
        <select value={role} onChange={event=>setRole(event.target.value)} aria-label="Filter by institution role"
          className="h-10 rounded-lg border border-[#e5dfd3] bg-white px-3 text-xs text-[#575349]">
          <option value="all">All institution roles</option>{roles.map(item=><option key={item} value={item}>{item.replaceAll("_"," ")}</option>)}
        </select>
      </div>
      <p className="mt-3 text-[10px] text-[#898377]">Showing {filtered.length} of {rows.length} loaded records.</p>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-left text-xs">
        <thead className="bg-white text-[9px] uppercase tracking-[.14em] text-[#858177]"><tr>
          <th className="px-5 py-3 font-semibold">Member</th><th className="px-5 py-3 font-semibold">Email</th>
          <th className="px-5 py-3 font-semibold">Role</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 font-semibold">Joined</th>
        </tr></thead>
        <tbody className="divide-y divide-[#f0ede7]">
          {filtered.length ? filtered.map((row,index)=><tr key={`${row.email}-${index}`} className="text-[#46463f]">
            <td className="px-5 py-4 font-semibold text-[#33342d]">{row.name}</td><td className="px-5 py-4">{row.email || "—"}</td>
            <td className="px-5 py-4 capitalize">{row.role.replaceAll("_"," ")}</td>
            <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-[9px] font-bold capitalize ${row.status==="active"?"bg-[#edf5ee] text-[#42744a]":"bg-[#f1efeb] text-[#77736b]"}`}>{row.status}</span></td>
            <td className="px-5 py-4">{row.joined}</td>
          </tr>) : <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-[#89857b]">No members match these filters.</td></tr>}
        </tbody>
      </table>
    </div>
  </section>;
}

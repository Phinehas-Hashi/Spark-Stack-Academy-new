"use client";

import { useEffect, useState, type FormEvent } from "react";
type Department = { id: string; name: string; code: string | null; description: string;
  is_active: boolean; created_at: string; updated_at?: string };
export default function InstitutionDepartmentManager({ institutionId }: { institutionId: string }) {
  const [items, setItems] = useState<Department[]>([]);
  const [editingId, setEditingId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch(`/api/institution/departments?institutionId=${encodeURIComponent(institutionId)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load departments");
      setItems(payload.departments ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load departments");
    } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [institutionId]);

  function resetForm() {
    setEditingId(""); setName(""); setCode(""); setDescription("");
  }
  function edit(item: Department) {
    setEditingId(item.id); setName(item.name); setCode(item.code ?? ""); setDescription(item.description ?? "");
    setError(""); setNotice("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/institution/departments", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institutionId, ...(editingId ? { departmentId: editingId } : {}), name, code, description }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to save department");
      setItems(current => editingId
        ? current.map(item => item.id === editingId ? payload.department : item).sort((a,b) => a.name.localeCompare(b.name))
        : [...current, payload.department].sort((a,b) => a.name.localeCompare(b.name)));
      resetForm();
      setNotice(editingId ? "Department changes saved." : "Department created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save department");
    } finally { setBusy(false); }
  }
  async function toggle(item: Department) {
    const action = item.is_active ? "deactivate" : "reactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${item.name}? Existing member records will be retained.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/institution/departments", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institutionId, departmentId: item.id, isActive: !item.is_active }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || `Unable to ${action} department`);
      setItems(current => current.map(row => row.id === item.id ? payload.department : row));
      setNotice(`Department ${item.is_active ? "deactivated" : "reactivated"}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to ${action} department`);
    } finally { setBusy(false); }
  }

  return <div className="grid gap-5 xl:grid-cols-[.85fr_1.15fr]">
    <form onSubmit={submit} className="h-fit rounded-2xl border border-[#e9e4da] bg-white p-5">
      <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#9b783d]">Organisation structure</p>
      <h2 className="mt-1 text-lg font-semibold text-[#292a25]">{editingId ? "Edit department" : "Create department"}</h2>
      <div className="mt-4 space-y-3">
        <label className="block text-xs font-semibold text-[#5e5a51]">Department name
          <input required minLength={2} maxLength={100} value={name} onChange={e=>setName(e.target.value)}
            placeholder="e.g. School of Computing" className="mt-1.5 w-full rounded-lg border border-[#e6e1d7] px-3 py-3 text-sm"/>
        </label>
        <label className="block text-xs font-semibold text-[#5e5a51]">Department code
          <input maxLength={24} value={code} onChange={e=>setCode(e.target.value)}
            placeholder="e.g. COMP" className="mt-1.5 w-full rounded-lg border border-[#e6e1d7] px-3 py-3 text-sm"/>
        </label>
        <label className="block text-xs font-semibold text-[#5e5a51]">Description
          <textarea rows={3} maxLength={500} value={description} onChange={e=>setDescription(e.target.value)}
            placeholder="Department purpose and scope" className="mt-1.5 w-full rounded-lg border border-[#e6e1d7] px-3 py-3 text-sm"/>
        </label>
        <button disabled={busy} className="w-full rounded-lg bg-[#292a25] px-4 py-3 text-xs font-semibold text-white disabled:opacity-50">
          {busy ? "Saving…" : editingId ? "Save department" : "Create department"}
        </button>
        {editingId && <button type="button" onClick={resetForm} disabled={busy}
          className="w-full rounded-lg border border-[#e6e1d7] px-4 py-2.5 text-xs font-semibold text-[#666157]">Cancel editing</button>}
        {error && <p role="alert" className="text-xs text-[#a33d31]">{error}</p>}
        {notice && <p role="status" className="text-xs text-[#39714a]">{notice}</p>}
      </div>
    </form>
    <section className="rounded-2xl border border-[#e9e4da] bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#9b783d]">Department register</p>
          <h2 className="mt-1 text-lg font-semibold text-[#292a25]">Your departments</h2></div>
        <span className="rounded-full bg-[#f4f1e9] px-3 py-1 text-xs font-semibold text-[#77694f]">{items.length} total</span>
      </div>
      {loading ? <p className="py-8 text-sm text-[#898378]">Loading departments…</p> : items.length ?
        <div className="mt-4 space-y-3">{items.map(item =>
          <article key={item.id} className="rounded-xl border border-[#eeeae2] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0"><h3 className="text-sm font-semibold text-[#33342d]">{item.name}</h3>
                <p className="mt-1 text-[10px] uppercase tracking-wider text-[#99948a]">{item.code || "No department code"}</p></div>
              <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${item.is_active ? "bg-[#edf5ee] text-[#42744a]" : "bg-[#f1efeb] text-[#77736b]"}`}>{item.is_active ? "Active" : "Inactive"}</span>
            </div>
            {item.description && <p className="mt-3 text-xs leading-5 text-[#77736b]">{item.description}</p>}
            <div className="mt-3 flex flex-wrap gap-3 border-t border-[#f0ede7] pt-3">
              <button type="button" onClick={()=>edit(item)} disabled={busy} className="text-xs font-semibold text-[#876a39] disabled:opacity-50">Edit details</button>
              <button type="button" onClick={()=>void toggle(item)} disabled={busy} className="text-xs font-semibold text-[#77736b] disabled:opacity-50">{item.is_active ? "Deactivate" : "Reactivate"}</button>
            </div>
          </article>)}</div> :
        <div className="mt-5 rounded-xl border border-dashed border-[#d9cfbb] bg-[#fbfaf7] p-8 text-center">
          <p className="text-sm font-semibold text-[#4d473c]">No departments yet</p>
          <p className="mt-2 text-xs text-[#888176]">Create your first department to organise academic and administrative teams.</p>
        </div>}
    </section>
  </div>;
}

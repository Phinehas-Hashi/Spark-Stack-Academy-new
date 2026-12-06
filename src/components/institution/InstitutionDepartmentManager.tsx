"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Pencil, Power } from "lucide-react";
import { AcademyConfirmDialog, AcademyOverlay } from "@/components/ui/academy-overlay";

type Department = {
  id: string; name: string; code: string | null; description: string;
  is_active: boolean; created_at: string; updated_at?: string;
};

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
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingDepartment, setPendingDepartment] = useState<Department | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/institution/departments?institutionId=${encodeURIComponent(institutionId)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load departments");
      setItems(payload.departments ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load departments");
    } finally {
      setLoading(false);
    }
  }, [institutionId]);

  useEffect(() => { void load(); }, [load]);

  function resetForm() {
    setEditingId(""); setName(""); setCode(""); setDescription("");
  }
  function openCreate() {
    resetForm(); setError(""); setNotice(""); setEditorOpen(true);
  }
  function edit(item: Department) {
    setEditingId(item.id); setName(item.name); setCode(item.code ?? "");
    setDescription(item.description ?? ""); setError(""); setNotice(""); setEditorOpen(true);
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
        ? current.map(item => item.id === editingId ? payload.department : item).sort((a, b) => a.name.localeCompare(b.name))
        : [...current, payload.department].sort((a, b) => a.name.localeCompare(b.name)));
      setEditorOpen(false);
      resetForm();
      setNotice(editingId ? "Department changes saved." : "Department created.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save department");
    } finally { setBusy(false); }
  }

  async function toggle() {
    if (!pendingDepartment || busy) return;
    const item = pendingDepartment;
    const action = item.is_active ? "deactivate" : "reactivate";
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
      setPendingDepartment(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to ${action} department`);
    } finally { setBusy(false); }
  }

  return <div>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#9b783d]">Organisation structure</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#292a25]">Department register</h2>
        <p className="mt-1 text-xs text-[#77736b]">Organise academic and administrative teams within your institution.</p>
      </div>
      <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-[#292a25] px-4 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#414239]">
        <Plus size={15}/> Add department
      </button>
    </div>

    {error && <p role="alert" className="mb-4 rounded-lg border border-[#efd5d0] bg-[#fff7f5] px-4 py-3 text-xs text-[#a33d31]">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-lg border border-[#d9e9dc] bg-[#f4faf4] px-4 py-3 text-xs text-[#39714a]">{notice}</p>}

    <section className="rounded-2xl border border-[#e9e4da] bg-white p-5 shadow-[0_8px_28px_rgba(33,31,25,.035)] sm:p-6">
      <div className="flex items-center justify-between gap-3 border-b border-[#f0ede7] pb-4">
        <div><h3 className="text-sm font-semibold text-[#292a25]">Your departments</h3>
          <p className="mt-1 text-[11px] text-[#898378]">Active and inactive department records</p></div>
        <span className="rounded-full bg-[#f4f1e9] px-3 py-1 text-xs font-semibold text-[#77694f]">{items.length} total</span>
      </div>
      {loading ? <p className="py-8 text-sm text-[#898378]">Loading departments…</p> : items.length ?
        <div className="divide-y divide-[#f0ede7]">{items.map(item =>
          <article key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-5 last:pb-1">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-[#33342d]">{item.name}</h4>
                <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${item.is_active ? "bg-[#edf5ee] text-[#42744a]" : "bg-[#f1efeb] text-[#77736b]"}`}>{item.is_active ? "Active" : "Inactive"}</span>
              </div>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-[#99948a]">{item.code || "No department code"}</p>
              {item.description && <p className="mt-2 max-w-2xl text-xs leading-5 text-[#77736b]">{item.description}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => edit(item)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e4da] px-3 py-2 text-[11px] font-semibold text-[#6e5a36] hover:bg-[#fbf8f0] disabled:opacity-50"><Pencil size={13}/> Edit</button>
              <button type="button" onClick={() => setPendingDepartment(item)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-[#e9e4da] px-3 py-2 text-[11px] font-semibold text-[#77736b] hover:bg-[#f7f5f0] disabled:opacity-50"><Power size={13}/>{item.is_active ? "Deactivate" : "Reactivate"}</button>
            </div>
          </article>)}</div> :
        <div className="py-12 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f5f0e5] text-[#98763b]"><Plus size={20}/></div>
          <p className="mt-4 text-sm font-semibold text-[#4d473c]">No departments yet</p>
          <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-[#888176]">Create your first department to organise academic and administrative teams.</p>
          <button type="button" onClick={openCreate} className="mt-4 rounded-lg border border-[#d9c9a9] px-4 py-2.5 text-xs font-semibold text-[#755c32] hover:bg-[#fbf8f0]">Create first department</button>
        </div>}
    </section>

    <AcademyOverlay open={editorOpen} onClose={() => !busy && setEditorOpen(false)} title={editingId ? "Edit department" : "Create department"}
      description="Set the department identity and scope. Existing member records are retained when a department is deactivated." variant="drawer">
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-xs font-semibold text-[#5e5a51]">Department name
          <input required minLength={2} maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. School of Computing"
            className="mt-1.5 w-full rounded-lg border border-[#e6e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#b28c4d]"/>
        </label>
        <label className="block text-xs font-semibold text-[#5e5a51]">Department code
          <input maxLength={24} value={code} onChange={e => setCode(e.target.value)} placeholder="e.g. COMP"
            className="mt-1.5 w-full rounded-lg border border-[#e6e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#b28c4d]"/>
        </label>
        <label className="block text-xs font-semibold text-[#5e5a51]">Description
          <textarea rows={4} maxLength={500} value={description} onChange={e => setDescription(e.target.value)} placeholder="Department purpose and scope"
            className="mt-1.5 w-full rounded-lg border border-[#e6e1d7] bg-white px-3 py-3 text-sm outline-none focus:border-[#b28c4d]"/>
        </label>
        {error && <p role="alert" className="rounded-lg bg-[#fff7f5] px-3 py-2 text-xs text-[#a33d31]">{error}</p>}
        <div className="flex flex-col-reverse gap-2 border-t border-[#eee8dc] pt-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setEditorOpen(false)} disabled={busy} className="rounded-lg border border-[#e5dfd3] px-4 py-3 text-xs font-semibold text-[#625d53]">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-[#292a25] px-5 py-3 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : editingId ? "Save changes" : "Create department"}</button>
        </div>
      </form>
    </AcademyOverlay>

    <AcademyConfirmDialog open={Boolean(pendingDepartment)} onClose={() => !busy && setPendingDepartment(null)} onConfirm={() => void toggle()}
      title={pendingDepartment?.is_active ? "Deactivate department?" : "Reactivate department?"}
      description={pendingDepartment ? `Are you sure you want to ${pendingDepartment.is_active ? "deactivate" : "reactivate"} “${pendingDepartment.name}”? Existing member records will be retained.` : ""}
      confirmLabel={pendingDepartment?.is_active ? "Deactivate department" : "Reactivate department"} busy={busy}
      tone={pendingDepartment?.is_active ? "danger" : "neutral"}/>
  </div>;
}

"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { AcademyConfirmDialog } from "@/components/ui/academy-overlay";

type PreviewRow = { email: string; line: number; issue?: string };
type ImportResult = { email: string; status: "linked" | "already_member" | "membership_exists" | "not_found" | "not_student" | "inactive" | "invalid" | "error"; message: string };

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell.trim()); cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell.trim()); cell = "";
      if (row.some(value => value.length > 0)) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell.trim());
  if (row.some(value => value.length > 0)) rows.push(row);
  return rows;
}

function downloadTemplate() {
  const content = "email\nstudent1@example.com\nstudent2@example.com\n";
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "spark-stack-institution-students-template.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function InstitutionBulkStudentImport({ institutionId }: { institutionId: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [results, setResults] = useState<ImportResult[]>([]);
  const [confirmImport, setConfirmImport] = useState(false);

  const validRows = useMemo(() => rows.filter(row => !row.issue), [rows]);
  const invalidCount = rows.length - validRows.length;

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setError(""); setResults([]); setRows([]);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Upload a CSV file. Download the template if your spreadsheet is in Excel format, then export it as CSV.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("The CSV file must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }
    const parsed = parseCsv(await file.text());
    if (parsed.length < 2) { setError("The file needs a header row and at least one student email."); return; }
    const headers = parsed[0].map(value => value.trim().toLowerCase());
    const emailIndex = headers.indexOf("email");
    if (emailIndex < 0) { setError('The first row must include an "email" column.'); return; }
    const seen = new Set<string>();
    const preview = parsed.slice(1).map((values, index) => {
      const email = (values[emailIndex] ?? "").trim().toLowerCase();
      let issue: string | undefined;
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) issue = "Invalid or missing email";
      else if (seen.has(email)) issue = "Duplicate email in this file";
      seen.add(email);
      return { email, line: index + 2, issue };
    });
    if (preview.length > 2000) { setError("A single file can contain at most 2,000 rows. Split larger registers into separate files."); return; }
    setRows(preview);
    setFileName(file.name);
  }

  async function importStudents() {
    if (!validRows.length || busy) return;
    setBusy(true); setError(""); setResults([]);
    const collected: ImportResult[] = [];
    const batches: PreviewRow[][] = [];
    for (let i = 0; i < validRows.length; i += 200) batches.push(validRows.slice(i, i + 200));
    try {
      for (let i = 0; i < batches.length; i += 1) {
        setProgress(`Processing batch ${i + 1} of ${batches.length}…`);
        const response = await fetch("/api/institution/members/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ institutionId, rows: batches[i].map(row => ({ email: row.email })) }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "The import could not be completed.");
        collected.push(...(payload.results ?? []));
        setResults([...collected]);
      }
      setProgress("Import completed.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The import stopped unexpectedly. Review the results before retrying.");
      setProgress("Import stopped. Successfully processed rows are shown below.");
    } finally {
      setBusy(false);
    }
  }

  const linked = results.filter(item => item.status === "linked").length;
  const unresolved = results.filter(item => !["linked", "already_member"].includes(item.status)).length;

  return (
    <>
    <section className="mb-6 overflow-hidden rounded-2xl border border-[#e7dfd0] bg-white shadow-[0_14px_40px_rgba(33,31,25,.045)]">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eee9df] bg-gradient-to-r from-[#fbf8f0] to-white px-5 py-5 sm:px-6">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#a27e3f]">Bulk onboarding</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-[#292a25]">Import a student register</h2>
          <p className="mt-2 max-w-2xl text-xs leading-5 text-[#77736b]">Upload a CSV containing student Academy email addresses. The importer checks each account and links eligible students to this institution in batches.</p>
        </div>
        <button type="button" onClick={downloadTemplate} className="rounded-lg border border-[#d9c9a9] bg-white px-3 py-2 text-xs font-semibold text-[#755c32] transition hover:bg-[#fbf8f0]">Download CSV template</button>
      </div>
      <div className="grid gap-5 p-5 sm:p-6 xl:grid-cols-[.9fr_1.1fr]">
        <div>
          <label className="flex min-h-[148px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#cfc3ad] bg-[#fcfbf8] px-5 py-6 text-center transition hover:border-[#a98a55] hover:bg-[#fbf8f0]">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-[#eee6d6] text-lg text-[#80663b]">↑</span>
            <span className="mt-3 text-sm font-semibold text-[#34352e]">Choose student CSV</span>
            <span className="mt-1 text-[11px] text-[#898377]">CSV only · maximum 2 MB · up to 2,000 rows</span>
            <input type="file" accept=".csv,text/csv" onChange={selectFile} disabled={busy} className="sr-only" />
          </label>
          {fileName && <p className="mt-3 truncate text-xs font-semibold text-[#5d574c]">{fileName}</p>}
          <div className="mt-4 rounded-xl bg-[#f7f5f0] p-4 text-xs leading-5 text-[#77736b]">
            <p className="font-semibold text-[#48463f]">Before importing</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Students must already have an active Academy student account.</li>
              <li>Unregistered, inactive, or non-student accounts are reported, not silently created.</li>
              <li>Existing institution members and duplicate rows are safely skipped.</li>
              <li>For new students, ask them to register first, then import the updated list.</li>
            </ul>
          </div>
          {rows.length > 0 && <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-[#eee9df] p-3"><p className="text-[9px] uppercase tracking-wider text-[#898377]">Rows</p><p className="mt-1 text-xl font-semibold text-[#292a25]">{rows.length}</p></div>
            <div className="rounded-lg border border-[#eee9df] p-3"><p className="text-[9px] uppercase tracking-wider text-[#898377]">Valid</p><p className="mt-1 text-xl font-semibold text-[#39744a]">{validRows.length}</p></div>
            <div className="rounded-lg border border-[#eee9df] p-3"><p className="text-[9px] uppercase tracking-wider text-[#898377]">Skipped</p><p className="mt-1 text-xl font-semibold text-[#a45a42]">{invalidCount}</p></div>
          </div>}
          {rows.length > 0 && <button type="button" onClick={() => setConfirmImport(true)} disabled={busy || validRows.length === 0} className="mt-4 w-full rounded-lg bg-[#24251f] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#393a32] disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Importing students…" : `Import ${validRows.length} valid students`}</button>}
          {progress && <p role="status" className="mt-3 text-xs text-[#6f654f]">{progress}</p>}
          {error && <p role="alert" className="mt-3 text-xs text-[#a33d31]">{error}</p>}
        </div>
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#9b783d]">Pre-import validation</p><h3 className="mt-1 text-sm font-semibold text-[#33342d]">Review student emails</h3></div><span className="rounded-full bg-[#f4f1e9] px-3 py-1 text-[10px] font-semibold text-[#77694f]">{rows.length} rows</span></div>
          <div className="mt-3 max-h-[270px] overflow-auto rounded-xl border border-[#eee9df]">
            {rows.length ? <table className="w-full text-left text-xs"><thead className="sticky top-0 bg-[#f8f7f3] text-[9px] uppercase tracking-wider text-[#858177]"><tr><th className="px-3 py-3">Line</th><th className="px-3 py-3">Student email</th><th className="px-3 py-3">Validation</th></tr></thead><tbody className="divide-y divide-[#f0ede7]">{rows.map(row=><tr key={row.line}><td className="px-3 py-2.5 text-[#898377]">{row.line}</td><td className="break-all px-3 py-2.5 text-[#393a33]">{row.email || "—"}</td><td className="px-3 py-2.5">{row.issue ? <span className="text-[#a33d31]">{row.issue}</span> : <span className="text-[#39744a]">Ready</span>}</td></tr>)}</tbody></table> : <div className="grid min-h-[190px] place-items-center px-5 text-center text-xs text-[#898377]">Choose a CSV to validate the register before making any changes.</div>}
          </div>
          {results.length > 0 && <div className="mt-4 rounded-xl border border-[#e9e4da] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-[#33342d]">Import report</p><span className="text-[10px] text-[#898377]">{results.length} processed</span></div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center"><div className="rounded-lg bg-[#edf5ee] p-2"><p className="text-lg font-semibold text-[#39744a]">{linked}</p><p className="text-[9px] text-[#52765a]">Linked</p></div><div className="rounded-lg bg-[#f4f1e9] p-2"><p className="text-lg font-semibold text-[#77694f]">{results.filter(item=>item.status==="already_member").length}</p><p className="text-[9px] text-[#77694f]">Already linked</p></div><div className="rounded-lg bg-[#fbefeb] p-2"><p className="text-lg font-semibold text-[#a45a42]">{unresolved}</p><p className="text-[9px] text-[#a45a42]">Needs attention</p></div></div>
            <div className="mt-3 max-h-40 space-y-2 overflow-auto">{results.map((item,index)=><div key={`${item.email}-${index}`} className="flex items-start justify-between gap-3 text-[10px]"><span className="min-w-0 break-all text-[#55534c]">{item.email}</span><span className={item.status==="linked"?"shrink-0 text-[#39744a]":"shrink-0 text-[#8a6c3d]"}>{item.message}</span></div>)}</div>
          </div>}
        </div>
      </div>
    </section>
    <AcademyConfirmDialog open={confirmImport} onClose={() => !busy && setConfirmImport(false)} onConfirm={() => { setConfirmImport(false); void importStudents(); }}
      title="Import this student register?"
      description={`You are about to process ${validRows.length} valid student email(s). ${invalidCount} row(s) will be skipped. Eligible existing Academy student accounts will be linked to this institution; no accounts will be created.`}
      confirmLabel={`Import ${validRows.length} students`} busy={busy} tone="neutral"/>
    </>
  );
}

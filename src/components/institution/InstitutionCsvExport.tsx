"use client";

type Props = { filename: string; headers: string[]; rows: (string | number | null | undefined)[][];
  label?: string };
function csvCell(value: string | number | null | undefined) {
  const text = String(value ?? "");
  return '"' + text.replace(/"/g, '""') + '"';
}
export function InstitutionCsvExport({ filename, headers, rows, label = "Export CSV" }: Props) {
  function download() {
    const csv = [headers, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename.endsWith(".csv") ? filename : filename + ".csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }
  return <button type="button" onClick={download} disabled={!rows.length}
    className="inline-flex items-center gap-2 rounded-lg border border-[#ded5c3] bg-white px-3 py-2 text-[10px] font-bold text-[#78613a] transition hover:border-[#b99b65] hover:bg-[#fbf8f0] disabled:cursor-not-allowed disabled:opacity-40">
    <span aria-hidden="true">↓</span>{label}
  </button>;
}

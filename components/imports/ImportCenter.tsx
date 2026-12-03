"use client";

import { useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  CloudUpload,
  FileSpreadsheet,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  Table2,
} from "lucide-react";

type CsvPreview = {
  fileName: string;
  headers: string[];
  rows: string[][];
  rowCount: number;
};

const fields = [
  { key: "order_id", label: "Order ID", required: true },
  { key: "ordered_at", label: "Order date & time", required: true },
  { key: "item_name", label: "Menu item", required: true },
  { key: "quantity", label: "Quantity", required: true },
  { key: "unit_price", label: "Unit price", required: true },
  { key: "category", label: "Category", required: false },
];

export function ImportCenter({ previewOnly = false }: { previewOnly?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [mappingSaved, setMappingSaved] = useState(false);

  async function inspectFile(file: File) {
    setError("");
    setPreview(null);
    setMappingSaved(false);
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("This preview can inspect CSV files. Excel parsing will be connected in the import backend phase.");
      return;
    }

    setBusy(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/v1/preview/imports", { method: "POST", body });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "The file could not be read.");
      const result = payload as CsvPreview;
      setPreview(result);
      const suggested: Record<string, string> = {};
      for (const field of fields) {
        const match = result.headers.find((header) => header.toLowerCase().replace(/[^a-z0-9]/g, "").includes(field.key.replace(/_/g, "")));
        if (match) suggested[field.key] = match;
      }
      setMapping(suggested);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The file could not be read.");
    } finally {
      setBusy(false);
    }
  }

  function loadSample() {
    const csv = [
      "order_id,ordered_at,item_name,category,quantity,unit_price",
      "10482,2026-12-03 12:42,Truffle Mushroom Pasta,Italian,2,1700",
      "10482,2026-12-03 12:42,House Lemonade,Drinks,1,340",
      "10481,2026-12-03 12:38,Crispy Chilli Chicken,Asian,2,860",
      "10480,2026-12-03 12:31,Garden Smash Burger,American,1,890",
      "10480,2026-12-03 12:31,Roasted Pumpkin Bowl,Healthy,2,1290",
    ].join("\n");
    inspectFile(new File([csv], "garden-bistro-sample.csv", { type: "text/csv" }));
  }

  return (
    <div className="mx-auto max-w-[1100px] space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#64816e]">Data management</p><h1 className="mt-1 text-[27px] font-semibold tracking-[-0.045em] text-[#1c2922] sm:text-[32px]">Import your orders</h1><p className="mt-1 text-[13px] text-[#7b8780]">Bring in a spreadsheet and map it to your restaurant data.</p></div>
        <button type="button" onClick={loadSample} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#dfe8e1] bg-white px-3.5 text-xs font-semibold text-[#4f6d57] transition hover:bg-[#f8fbf8]"><Table2 size={15} />Try sample data</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(260px,.85fr)]">
        <section className="rounded-2xl border border-[#e5ebe5] bg-white p-5 shadow-[0_2px_10px_rgba(22,44,31,0.025)] sm:p-7">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#e9f3ec] text-[#3f7956]"><CloudUpload size={19} /></span>
            <div><h2 className="text-[14px] font-semibold text-[#2d3a31]">Upload a data file</h2><p className="mt-0.5 text-[11px] text-[#89948d]">CSV preview is available now; saving imports comes next.</p></div>
          </div>

          <button type="button" onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) inspectFile(file); }} className="mt-6 flex min-h-[190px] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#cbd9cd] bg-[#fbfdfb] px-5 text-center transition hover:border-[#72a381] hover:bg-[#f6faf6]">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-[#4f8560] shadow-sm"><FileSpreadsheet size={22} /></span>
            <span className="mt-3 text-[13px] font-semibold text-[#3e4e43]">Drop your CSV file here</span>
            <span className="mt-1 text-[11px] text-[#939d96]">or <span className="font-semibold text-[#477957]">browse files</span> from your computer</span>
            <span className="mt-3 rounded-md bg-[#f0f4f0] px-2 py-1 text-[9px] font-medium text-[#79867d]">CSV · up to 8 MB · private preview</span>
          </button>
          <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) inspectFile(file); event.target.value = ""; }} />

          {busy && <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#f1f6f2] px-3 py-2.5 text-xs text-[#58705e]"><LoaderCircle size={15} className="animate-spin" />Reading the first rows…</div>}
          {error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-[#f0dfd8] bg-[#fff8f5] px-3 py-2.5 text-xs leading-relaxed text-[#a45e48]"><CircleAlert size={15} className="mt-0.5 shrink-0" />{error}</div>}

          {preview && <div className="mt-5 rounded-xl border border-[#e3ece4] bg-[#fbfdfb] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#e8f2ea] text-[#4a8059]"><FileSpreadsheet size={15} /></span><span><span className="block text-[11px] font-semibold text-[#47574b]">{preview.fileName}</span><span className="block text-[9px] text-[#929d95]">{preview.rowCount.toLocaleString()} data rows detected</span></span></div><span className="inline-flex items-center gap-1 rounded-full bg-[#e8f5ec] px-2 py-1 text-[9px] font-semibold text-[#3e8053]"><Check size={11} /> Preview ready</span></div>
            <div className="mt-4 overflow-x-auto rounded-lg border border-[#e8ede8] bg-white">
              <table className="w-full min-w-[520px] border-collapse text-left text-[10px]"><thead><tr className="bg-[#f7f9f7]">{preview.headers.map((header) => <th key={header} className="border-b border-[#e9eee9] px-2.5 py-2 font-semibold text-[#7c8980]">{header}</th>)}</tr></thead><tbody>{preview.rows.slice(0, 5).map((row, rowIndex) => <tr key={rowIndex} className="border-b border-[#f0f3f0] last:border-0">{preview.headers.map((header, cellIndex) => <td key={`${rowIndex}-${header}`} className="max-w-[180px] truncate px-2.5 py-2 text-[#58645b]">{row[cellIndex] ?? "—"}</td>)}</tr>)}</tbody></table>
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-[#7f8a82]"><ShieldCheck size={13} className="mt-0.5 shrink-0 text-[#5e8a68]" />This is a local preview only. No rows are saved to the database yet.</p>
          </div>}
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-[#e5ebe5] bg-white p-5 shadow-[0_2px_10px_rgba(22,44,31,0.025)]">
            <h2 className="text-[13px] font-semibold text-[#334137]">Import steps</h2>
            <div className="mt-4 space-y-4">
              {[
                { step: "01", title: "Upload file", description: "Choose your order spreadsheet", active: !preview },
                { step: "02", title: "Map columns", description: "Match your headers to order fields", active: Boolean(preview) },
                { step: "03", title: "Review & import", description: "Check data quality before saving", active: false },
              ].map((item, index) => <div key={item.step} className="relative flex gap-3">{index < 2 && <span className="absolute left-[13px] top-7 h-8 w-px bg-[#e7ece7]" />}<span className={`z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[9px] font-bold ${item.active ? "bg-[#e5f1e8] text-[#36724d]" : "bg-[#f3f5f3] text-[#9ba59d]"}`}>{preview && index === 0 ? <Check size={13} /> : item.step}</span><span className="pt-0.5"><span className={`block text-[11px] font-semibold ${item.active ? "text-[#3e5d46]" : "text-[#657168]"}`}>{item.title}</span><span className="mt-0.5 block text-[9px] text-[#9aa39d]">{item.description}</span></span></div>)}
            </div>
          </section>

          <section className="rounded-2xl border border-[#e2eadf] bg-[#f0f6ef] p-5">
            <div className="flex items-center gap-2 text-[#507450]"><ShieldCheck size={15} /><h2 className="text-[11px] font-semibold">Recommended columns</h2></div>
            <div className="mt-3 flex flex-wrap gap-1.5">{["order_id", "date/time", "item", "quantity", "unit_price"].map((field) => <code key={field} className="rounded-md border border-[#dfe9dd] bg-white/80 px-1.5 py-1 text-[9px] text-[#637565]">{field}</code>)}</div>
            <p className="mt-3 text-[10px] leading-relaxed text-[#7c8d7d]">Category is optional. Column names can be mapped after the preview step.</p>
          </section>

          {preview && <section className="rounded-2xl border border-[#e5ebe5] bg-white p-5 shadow-[0_2px_10px_rgba(22,44,31,0.025)]">
            <div className="flex items-center justify-between"><h2 className="text-[13px] font-semibold text-[#334137]">Map your columns</h2><button type="button" aria-label="Reset mapping" onClick={() => { setMapping({}); setMappingSaved(false); }} className="rounded-md p-1.5 text-[#929c95] hover:bg-[#f4f7f4]"><RotateCcw size={13} /></button></div>
            <div className="mt-3 space-y-2.5">{fields.map((field) => <label key={field.key} className="block"><span className="mb-1 flex justify-between text-[9px] font-medium text-[#69766d]"><span>{field.label}{field.required ? <span className="text-[#c37456"> *</span> : null}</span><span className="text-[#a0a9a2]">{field.required ? "Required" : "Optional"}</span></span><span className="relative block"><select value={mapping[field.key] ?? ""} onChange={(event) => { setMapping((current) => ({ ...current, [field.key]: event.target.value })); setMappingSaved(false); }} className="h-9 w-full appearance-none rounded-lg border border-[#e3e9e4] bg-white px-2.5 pr-8 text-[10px] text-[#526057] outline-none focus:border-[#78a184]"><option value="">Choose a column…</option>{preview.headers.map((header) => <option key={header} value={header}>{header}</option>)}</select><ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-3 text-[#8e9a91]" /></span></label>)}</div>
            <button type="button" onClick={() => setMappingSaved(true)} className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#25563e] text-[10px] font-semibold text-white transition hover:bg-[#1b4531]">{mappingSaved ? <><Check size={13} /> Mapping saved for preview</> : <>Save mapping <ArrowRight size={13} /></>}</button>
            {!previewOnly && <p className="mt-2 text-center text-[9px] text-[#9aa49d]">Database persistence is not connected yet.</p>}
          </section>}
        </aside>
      </div>

      <div className="flex items-center justify-center gap-1.5 pb-2 text-[9px] text-[#a0aaa3]">{previewOnly ? "Starter preview · sample or selected CSV stays in this workspace" : "Import preview only · records are not persisted yet"}</div>
    </div>
  );
}

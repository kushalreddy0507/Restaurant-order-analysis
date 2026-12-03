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
        <div><p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-sage-text">Data management</p><h1 className="mt-1 text-[27px] font-semibold tracking-[-0.045em] text-ink sm:text-[32px]">Import your orders</h1><p className="mt-1 text-[13px] text-sage-text">Bring in a spreadsheet and map it to your restaurant data.</p></div>
        <button type="button" onClick={loadSample} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-white px-3.5 text-xs font-semibold text-sage-text transition hover:bg-ivory"><Table2 size={15} />Try sample data</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(260px,.85fr)]">
        <section className="rounded-2xl border border-line bg-white p-5 shadow-md sm:p-7">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-cream text-sage-text"><CloudUpload size={19} /></span>
            <div><h2 className="text-[14px] font-semibold text-ink">Upload a data file</h2><p className="mt-0.5 text-[11px] text-sage-text">CSV preview is available now; saving imports comes next.</p></div>
          </div>

          <button type="button" onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) inspectFile(file); }} className="mt-6 flex min-h-[190px] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-grey-soft bg-white px-5 text-center transition hover:border-champagne hover:bg-ivory">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-sage-text shadow-sm"><FileSpreadsheet size={22} /></span>
            <span className="mt-3 text-[13px] font-semibold text-emerald">Drop your CSV file here</span>
            <span className="mt-1 text-[11px] text-sage-text">or <span className="font-semibold text-sage-text">browse files</span> from your computer</span>
            <span className="mt-3 rounded-md bg-ivory px-2 py-1 text-[9px] font-medium text-sage-text">CSV · up to 8 MB · private preview</span>
          </button>
          <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) inspectFile(file); event.target.value = ""; }} />

          {busy && <div className="mt-4 flex items-center gap-2 rounded-xl bg-ivory px-3 py-2.5 text-xs text-sage-text"><LoaderCircle size={15} className="animate-spin" />Reading the first rows…</div>}
          {error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-rose bg-ivory px-3 py-2.5 text-xs leading-relaxed text-rose-ink"><CircleAlert size={15} className="mt-0.5 shrink-0" />{error}</div>}

          {preview && <div className="mt-5 rounded-xl border border-line bg-white p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-cream text-sage-text"><FileSpreadsheet size={15} /></span><span><span className="block text-[11px] font-semibold text-sage-text">{preview.fileName}</span><span className="block text-[9px] text-sage-text">{preview.rowCount.toLocaleString()} data rows detected</span></span></div><span className="inline-flex items-center gap-1 rounded-full bg-cream px-2 py-1 text-[9px] font-semibold text-sage-text"><Check size={11} /> Preview ready</span></div>
            <div className="mt-4 overflow-x-auto rounded-lg border border-line bg-white">
              <table className="w-full min-w-[520px] border-collapse text-left text-[10px]"><thead><tr className="bg-ivory">{preview.headers.map((header) => <th key={header} className="border-b border-line px-2.5 py-2 font-semibold text-sage-text">{header}</th>)}</tr></thead><tbody>{preview.rows.slice(0, 5).map((row, rowIndex) => <tr key={rowIndex} className="border-b border-line last:border-0">{preview.headers.map((header, cellIndex) => <td key={`${rowIndex}-${header}`} className="max-w-[180px] truncate px-2.5 py-2 text-sage-text">{row[cellIndex] ?? "—"}</td>)}</tr>)}</tbody></table>
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-sage-text"><ShieldCheck size={13} className="mt-0.5 shrink-0 text-sage-text" />This is a local preview only. No rows are saved to the database yet.</p>
          </div>}
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-line bg-white p-5 shadow-md">
            <h2 className="text-[13px] font-semibold text-ink">Import steps</h2>
            <div className="mt-4 space-y-4">
              {[
                { step: "01", title: "Upload file", description: "Choose your order spreadsheet", active: !preview },
                { step: "02", title: "Map columns", description: "Match your headers to order fields", active: Boolean(preview) },
                { step: "03", title: "Review & import", description: "Check data quality before saving", active: false },
              ].map((item, index) => <div key={item.step} className="relative flex gap-3">{index < 2 && <span className="absolute left-[13px] top-7 h-8 w-px bg-cream" />}<span className={`z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[9px] font-bold ${item.active ? "bg-cream text-sage-text" : "bg-ivory text-sage-text"}`}>{preview && index === 0 ? <Check size={13} /> : item.step}</span><span className="pt-0.5"><span className={`block text-[11px] font-semibold ${item.active ? "text-sage-text" : "text-sage-text"}`}>{item.title}</span><span className="mt-0.5 block text-[9px] text-sage-text">{item.description}</span></span></div>)}
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-ivory p-5">
            <div className="flex items-center gap-2 text-sage-text"><ShieldCheck size={15} /><h2 className="text-[11px] font-semibold">Recommended columns</h2></div>
            <div className="mt-3 flex flex-wrap gap-1.5">{["order_id", "date/time", "item", "quantity", "unit_price"].map((field) => <code key={field} className="rounded-md border border-line bg-white/80 px-1.5 py-1 text-[9px] text-sage-text">{field}</code>)}</div>
            <p className="mt-3 text-[10px] leading-relaxed text-sage-text">Category is optional. Column names can be mapped after the preview step.</p>
          </section>

          {preview && <section className="rounded-2xl border border-line bg-white p-5 shadow-md">
            <div className="flex items-center justify-between"><h2 className="text-[13px] font-semibold text-ink">Map your columns</h2><button type="button" aria-label="Reset mapping" onClick={() => { setMapping({}); setMappingSaved(false); }} className="rounded-md p-1.5 text-sage-text hover:bg-ivory"><RotateCcw size={13} /></button></div>
            <div className="mt-3 space-y-2.5">{fields.map((field) => <label key={field.key} className="block"><span className="mb-1 flex justify-between text-[9px] font-medium text-sage-text"><span>{field.label}{field.required ? <span className="text-champagne-ink"> *</span> : null}</span><span className="text-sage-text">{field.required ? "Required" : "Optional"}</span></span><span className="relative block"><select value={mapping[field.key] ?? ""} onChange={(event) => { setMapping((current) => ({ ...current, [field.key]: event.target.value })); setMappingSaved(false); }} className="h-9 w-full appearance-none rounded-lg border border-line bg-cream px-2.5 pr-8 text-[10px] text-sage-text outline-none focus:border-rose"><option value="">Choose a column…</option>{preview.headers.map((header) => <option key={header} value={header}>{header}</option>)}</select><ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-3 text-sage-text" /></span></label>)}</div>
            <button type="button" onClick={() => setMappingSaved(true)} className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-emerald text-[10px] font-semibold text-ivory transition hover:bg-emerald-light">{mappingSaved ? <><Check size={13} /> Mapping saved for preview</> : <>Save mapping <ArrowRight size={13} /></>}</button>
            {!previewOnly && <p className="mt-2 text-center text-[9px] text-sage-text">Database persistence is not connected yet.</p>}
          </section>}
        </aside>
      </div>

      <div className="flex items-center justify-center gap-1.5 pb-2 text-[9px] text-sage-text">{previewOnly ? "Starter preview · sample or selected CSV stays in this workspace" : "Import preview only · records are not persisted yet"}</div>
    </div>
  );
}

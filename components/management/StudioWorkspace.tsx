"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import { currency } from "@/lib/management/analytics";
import { Panel, PanelHeading, StatusPill } from "./ManagementShared";

export type DirectorySection = "restaurants" | "items" | "categories" | "customers";
export type DirectoryRow = { id: string; name: string } & Record<string, unknown>;
type Section = DirectorySection;
type RecordRow = DirectoryRow;
type ListResult = Partial<Record<Section, RecordRow[]>> & { pagination: { pages: number; total: number } };
type ListOptions = { page: number; limit: number; search?: string; restaurantId?: string };
export type DirectorySource = {
  list: (section: DirectorySection, options: ListOptions) => Promise<{ rows: DirectoryRow[]; pages: number }>;
  save: (section: DirectorySection, values: Record<string, unknown>, id?: string) => Promise<unknown>;
  remove: (section: DirectorySection, id: string) => Promise<unknown>;
};
type Field = { key: string; label: string; type?: "number" | "checkbox" | "email" | "tel" | "select" | "tags"; required?: boolean; createOnly?: boolean; nullable?: boolean; maxLength?: number; defaultValue?: string | boolean; step?: string };
type Fields = Record<string, string | boolean>;

const sections: Record<Section, { label: string; singular: string; path: string; fields: Field[] }> = {
  restaurants: { label: "Outlets", singular: "outlet", path: "/restaurants", fields: [
    { key: "name", label: "Name", required: true, maxLength: 100 },
    { key: "slug", label: "Outlet code (lowercase words separated by hyphens)", required: true, createOnly: true, maxLength: 60 },
    { key: "city", label: "City", required: true, maxLength: 80 },
    { key: "location", label: "Address", nullable: true, maxLength: 160 },
    { key: "phone", label: "Phone", type: "tel", nullable: true, maxLength: 24 },
    { key: "description", label: "Description", maxLength: 300 },
    { key: "mark", label: "Initials", maxLength: 8 },
    { key: "hasBar", label: "Has a bar", type: "checkbox" },
  ] },
  items: { label: "Menu items", singular: "menu item", path: "/admin/menu-items", fields: [
    { key: "restaurantId", label: "Outlet", type: "select", required: true, createOnly: true },
    { key: "name", label: "Name", required: true, maxLength: 100 },
    { key: "category", label: "Category", type: "select", required: true },
    { key: "price", label: "Price (₹)", type: "number", required: true, step: "0.01" },
    { key: "costPrice", label: "Cost (₹)", type: "number", required: true, step: "0.01", defaultValue: "0" },
    { key: "stockQuantity", label: "Opening stock", type: "number", createOnly: true, defaultValue: "0" },
    { key: "lowStockAt", label: "Low-stock alert at", type: "number", defaultValue: "10" },
    { key: "description", label: "Description", maxLength: 300 },
    { key: "dietaryTags", label: "Dietary labels (comma separated)", type: "tags", maxLength: 240 },
    { key: "allergens", label: "Allergens (comma separated)", type: "tags", maxLength: 240 },
    { key: "allergenInfoVerified", label: "Allergen information verified", type: "checkbox" },
    { key: "isVeg", label: "Vegetarian", type: "checkbox", defaultValue: true },
    { key: "isAlcoholic", label: "Alcoholic", type: "checkbox" },
    { key: "isActive", label: "Available on the menu", type: "checkbox", defaultValue: true },
  ] },
  categories: { label: "Categories", singular: "category", path: "/categories", fields: [
    { key: "name", label: "Name", required: true, maxLength: 60 },
    { key: "description", label: "Description", nullable: true, maxLength: 240 },
  ] },
  customers: { label: "Customers", singular: "customer", path: "/customers", fields: [
    { key: "name", label: "Name", required: true, maxLength: 100 },
    { key: "email", label: "Email", type: "email", nullable: true, maxLength: 160 },
    { key: "phone", label: "Phone", type: "tel", nullable: true, maxLength: 24 },
  ] },
};

const liveDirectory: DirectorySource = {
  async list(section, options) {
    const { data } = await apiClient.get<ListResult>(sections[section].path, { params: options });
    return { rows: data[section] ?? [], pages: data.pagination.pages };
  },
  save(section, values, id) {
    const path = sections[section].path;
    return id ? apiClient.patch(`${path}/${encodeURIComponent(id)}`, values) : apiClient.post(path, values);
  },
  remove(section, id) {
    return apiClient.delete(`${sections[section].path}/${encodeURIComponent(id)}`);
  },
};

function recordDetails(section: Section, row: RecordRow) {
  switch (section) {
    case "restaurants": return [row.city, row.address, row.phone, row.hasBar ? "Bar" : ""].filter(Boolean).join(" · ");
    case "items": return [row.restaurantName, row.category, currency(Number(row.price)), `${row.stockQuantity} in stock`].filter(Boolean).join(" · ");
    case "categories": return [row.description, `${row.itemCount} menu items`].filter(Boolean).join(" · ");
    case "customers": return [row.email, row.phone, `${row.orderCount} orders`].filter(Boolean).join(" · ");
  }
}

function getFormFields(fields: Field[], record?: RecordRow): Fields {
  return Object.fromEntries(fields.map((field) => {
    const value = record?.[field.key === "location" ? "address" : field.key] ?? field.defaultValue;
    return [field.key, field.type === "checkbox" ? Boolean(value) : String(value ?? "")];
  }));
}

async function selectOptions(source: DirectorySource, section: "restaurants" | "categories") {
  const records: RecordRow[] = [];
  for (let page = 1; ; page += 1) {
    const { rows, pages } = await source.list(section, { page, limit: 100 });
    records.push(...rows);
    if (page >= pages) return records;
  }
}

function Directory({ section, canDelete, source }: { section: Section; canDelete: boolean; source: DirectorySource }) {
  const config = sections[section];
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [outlets, setOutlets] = useState<RecordRow[]>([]);
  const [categories, setCategories] = useState<RecordRow[]>([]);
  const [outlet, setOutlet] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [version, setVersion] = useState(0);
  const [editor, setEditor] = useState<{ row?: RecordRow; fields: Fields } | null>(null);
  const [removal, setRemoval] = useState<RecordRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (section !== "items") return;
    let active = true;
    Promise.all([selectOptions(source, "restaurants"), selectOptions(source, "categories")]).then(([nextOutlets, nextCategories]) => {
      if (!active) return;
      setOutlets(nextOutlets);
      setCategories(nextCategories);
    }).catch((error) => { if (active) setActionError(apiErrorMessage(error, "Outlets and categories could not be loaded.")); });
    return () => { active = false; };
  }, [section, source]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setListError("");
    source.list(section, { page, limit: 25, search: query || undefined, restaurantId: outlet || undefined })
      .then(({ rows: nextRows, pages: nextPages }) => {
        if (!active) return;
        const lastPage = Math.max(1, nextPages);
        if (page > lastPage) { setPage(lastPage); return; }
        setRows(nextRows);
        setPages(lastPage);
      })
      .catch((error) => { if (active) setListError(apiErrorMessage(error, `${config.label} could not be loaded.`)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [config, outlet, page, query, section, source, version]);

  const refresh = () => setVersion((previous) => previous + 1);
  const startEdit = (row?: RecordRow) => {
    setActionError("");
    setNotice("");
    setRemoval(null);
    setEditor({ row, fields: { ...getFormFields(config.fields, row), ...(section === "items" && !row && outlet ? { restaurantId: outlet } : {}) } });
  };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    setBusy(true);
    setActionError("");
    const values = Object.fromEntries(config.fields.filter((field) => !editor.row || !field.createOnly).map((field) => {
      const value = editor.fields[field.key];
      return [field.key, field.type === "number" ? Number(value) : field.type === "tags" ? String(value).split(",").map((tag) => tag.trim()).filter(Boolean) : value === "" && field.nullable ? null : value];
    }));
    if (section === "items" && !editor.row) values.openingStock = values.stockQuantity;
    try {
      await source.save(section, values, editor.row?.id);
      setNotice(`${values.name} saved.`);
      setEditor(null);
      refresh();
    } catch (error) {
      setActionError(apiErrorMessage(error, `The ${config.singular} could not be saved.`));
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!removal || busy) return;
    setBusy(true);
    setActionError("");
    try {
      await source.remove(section, removal.id);
      setNotice(`${removal.name} ${section === "items" ? "archived" : "deleted"}.`);
      setRemoval(null);
      refresh();
    } catch (error) {
      setActionError(apiErrorMessage(error, `The ${config.singular} could not be removed.`));
    } finally { setBusy(false); }
  }

  return <>
    <div className="flex flex-wrap items-center gap-3">
      {section === "items" ? <label className="flex items-center gap-2">Outlet <select className="mg-simple-select" value={outlet} onChange={(event) => { setOutlet(event.target.value); setPage(1); }}><option value="">All outlets</option>{outlets.map((record) => <option key={record.id} value={record.id}>{record.name}</option>)}</select></label> : null}
      {section === "customers" ? <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); setQuery(search.trim()); setPage(1); }}><input className="mg-input max-w-64" aria-label="Search customers" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email, or phone" /><button className="mg-btn mg-btn-ghost">Search</button>{query ? <button type="button" className="mg-btn mg-btn-ghost" onClick={() => { setSearch(""); setQuery(""); setPage(1); }}>Clear</button> : null}</form> : null}
      <button type="button" className="mg-btn mg-btn-primary" disabled={busy || (section === "items" && (!outlets.length || !categories.length))} onClick={() => startEdit()}>Add {config.singular}</button>
    </div>
    {notice ? <p className="mg-inline-success" role="status">{notice}</p> : null}
    {actionError ? <p role="alert">{actionError}</p> : null}
    {editor ? <Panel>
      <PanelHeading title={`${editor.row ? "Edit" : "Add"} ${config.singular}`} />
      <form onSubmit={save} className="px-4 pb-4 sm:px-5">
        <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy}>
          {config.fields.filter((field) => !editor.row || !field.createOnly).map((field) => {
            const value = editor.fields[field.key];
            const update = (next: string | boolean) => setEditor((current) => current && { ...current, fields: { ...current.fields, [field.key]: next } });
            if (field.type === "checkbox") return <label key={field.key} className="flex items-center gap-2"><input type="checkbox" checked={Boolean(value)} onChange={(event) => update(event.target.checked)} />{field.label}</label>;
            if (field.type === "select") return <label key={field.key} className="grid gap-1">{field.label}<select className="mg-input" value={String(value)} required={field.required} onChange={(event) => update(event.target.value)}><option value="">Choose {field.label.toLowerCase()}</option>{(field.key === "restaurantId" ? outlets : categories).map((option) => <option key={option.id} value={field.key === "restaurantId" ? option.id : option.name}>{option.name}</option>)}</select></label>;
            return <label key={field.key} className="grid gap-1">{field.label}<input className="mg-input" type={field.type === "tags" ? "text" : field.type ?? "text"} required={field.required} min={field.type === "number" ? 0 : undefined} step={field.step} maxLength={field.maxLength} pattern={field.key === "slug" ? "[a-z0-9]+(?:-[a-z0-9]+)*" : undefined} value={String(value)} onChange={(event) => update(event.target.value)} placeholder={field.type === "tags" ? "e.g. Vegan, Gluten-free" : undefined} /></label>;
          })}
        </fieldset>
        <div className="mt-4 flex gap-2"><button className="mg-btn mg-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button><button type="button" className="mg-btn mg-btn-ghost" disabled={busy} onClick={() => { setEditor(null); setActionError(""); }}>Cancel</button></div>
      </form>
    </Panel> : null}
    {removal ? <Panel>
      <PanelHeading title={`${section === "items" ? "Archive" : "Delete"} ${removal.name}?`} hint={section === "restaurants" ? "Deleting an outlet also removes its menu and tables. Outlets with order history are protected." : undefined} />
      <div className="flex gap-2 px-4 pb-4 sm:px-5"><button type="button" className="mg-btn mg-btn-primary" disabled={busy} onClick={() => void remove()}>{section === "items" ? "Archive item" : "Delete record"}</button><button type="button" className="mg-btn mg-btn-ghost" disabled={busy} onClick={() => { setRemoval(null); setActionError(""); }}>Cancel</button></div>
    </Panel> : null}
    <Panel>
      <PanelHeading title={config.label} />
      {loading ? <p className="px-5 pb-5" role="status">Loading {config.label.toLowerCase()}…</p> : listError ? <div className="px-5 pb-5"><p role="alert">{listError}</p><button type="button" className="mg-btn mg-btn-ghost mt-2" onClick={refresh}>Retry</button></div> : !rows.length ? <p className="px-5 pb-5">No {config.label.toLowerCase()} found.</p> : <ul className="divide-y divide-[var(--line)] px-4 pb-4 sm:px-5">
        {rows.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div><div className="flex items-center gap-2"><strong>{row.name}</strong>{section === "items" && !row.isActive ? <StatusPill>Archived</StatusPill> : null}</div><small>{recordDetails(section, row)}</small></div>
          <div className="flex gap-2"><button type="button" className="mg-btn mg-btn-ghost" aria-label={`Edit ${row.name}`} disabled={busy} onClick={() => startEdit(row)}>Edit</button>{(canDelete || section === "items") && (section !== "items" || row.isActive) ? <button type="button" className="mg-btn mg-btn-ghost" aria-label={`${section === "items" ? "Archive" : "Delete"} ${row.name}`} disabled={busy} onClick={() => { setEditor(null); setRemoval(row); setActionError(""); setNotice(""); }}>{section === "items" ? "Archive" : "Delete"}</button> : null}</div>
        </li>)}
      </ul>}
      {pages > 1 ? <nav className="flex items-center justify-between gap-3 px-4 pb-4 sm:px-5" aria-label={`${config.label} pagination`}><button type="button" className="mg-btn mg-btn-ghost" disabled={page === 1 || loading || busy} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" className="mg-btn mg-btn-ghost" disabled={page === pages || loading || busy} onClick={() => setPage(page + 1)}>Next</button></nav> : null}
    </Panel>
  </>;
}

export function StudioDirectory({ canDelete, source = liveDirectory }: { canDelete: boolean; source?: DirectorySource }) {
  const [section, setSection] = useState<Section>("restaurants");
  return <div className="mg-content-page">
    <nav className="flex flex-wrap gap-2" aria-label="Studio management">
      {(Object.keys(sections) as Section[]).map((key) => <button type="button" key={key} aria-pressed={section === key} className={`mg-btn ${section === key ? "mg-btn-primary" : "mg-btn-ghost"}`} onClick={() => setSection(key)}>{sections[key].label}</button>)}
    </nav>
    <Directory key={section} section={section} canDelete={canDelete} source={source} />
  </div>;
}

export function StudioWorkspace() {
  const { user } = useAuth();
  const canManage = user?.role === "ADMIN" || user?.role === "MANAGER";

  return <main className="mg-main mx-auto w-full"><div className="mg-content-page">
    <div className="mg-page-heading"><h1>Manage Studio</h1><div className="flex flex-wrap justify-end gap-2">{canManage ? <Link className="mg-btn mg-btn-primary" href="/management/analytics">Revenue &amp; Analytics</Link> : null}<Link className="mg-btn mg-btn-ghost" href="/management">Back to Restaurant Studio</Link></div></div>
    {canManage ? <StudioDirectory canDelete={user.role === "ADMIN"} /> : <p>Studio management requires an administrator or manager account.</p>}
  </div></main>;
}

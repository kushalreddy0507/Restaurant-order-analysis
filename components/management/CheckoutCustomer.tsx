"use client";

import { useEffect, useState } from "react";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";

type Customer = { id: string; name: string; email: string | null; phone: string | null };

export function CheckoutCustomer({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Customer | null>(null);
  const [result, setResult] = useState<{ search: string; customers: Customer[]; error?: string } | null>(null);
  const search = query.trim();

  useEffect(() => {
    if (value || search.length < 2) return;
    let active = true;
    const timer = window.setTimeout(() => {
      apiClient.get<{ customers: Customer[] }>("/customers", { params: { search, limit: 8 } })
        .then(({ data }) => { if (active) setResult({ search, customers: data.customers }); })
        .catch((error) => { if (active) setResult({ search, customers: [], error: apiErrorMessage(error, "Customers could not be found.") }); });
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [value, search]);

  return <div className="mg-panel grid gap-2 p-3">
    {value && selected ? <div className="flex items-center justify-between gap-2"><span>Customer <strong>{selected.name}</strong></span><button type="button" className="mg-btn mg-btn-ghost" onClick={() => onChange("")}>Clear</button></div> : <>
      <label className="grid gap-1">Customer (optional)<input className="mg-input" placeholder="Name, email, or phone" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      {search.length >= 2 ? result?.search !== search ? <small role="status">Searching customers…</small> : result.error ? <p role="alert">{result.error}</p> : result.customers.length ? <ul className="grid gap-1">
        {result.customers.map((customer) => <li key={customer.id}><button type="button" className="mg-btn mg-btn-ghost whitespace-normal text-left" onClick={() => { setSelected(customer); setQuery(""); onChange(customer.id); }}>{customer.name}{customer.email || customer.phone ? ` · ${customer.email ?? customer.phone}` : ""}</button></li>)}
      </ul> : <small>No matching customers.</small> : null}
    </>}
  </div>;
}

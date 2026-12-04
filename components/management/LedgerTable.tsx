"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export function LedgerTable({ label, columns, children }: { label: string; columns: readonly string[]; children: ReactNode }) {
  const scrollArea = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const area = scrollArea.current;
    if (!area) return;
    const measure = () => setOverflow(area.scrollWidth > area.clientWidth + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    if (area.firstElementChild) observer.observe(area.firstElementChild);
    measure();
    return () => observer.disconnect();
  }, []);

  return <>
    {overflow ? <p id={hintId} className="mg-table-scroll-hint">Scroll to see all columns.</p> : null}
    <div className="mg-table-scroll mg-ledger-scroll" ref={scrollArea} role="region" aria-label={label} aria-describedby={overflow ? hintId : undefined} tabIndex={overflow ? 0 : undefined}>
      <table className="mg-data-table mg-ledger-table" role="table" aria-label={label}>
        <thead role="rowgroup"><tr role="row">{columns.map((column) => <th key={column} scope="col" role="columnheader">{column}</th>)}</tr></thead>
        <tbody role="rowgroup">{children}</tbody>
      </table>
    </div>
  </>;
}

export function LedgerCell({ label, children, action = false }: { label: string; children: ReactNode; action?: boolean }) {
  return <td role="cell" className={action ? "mg-ledger-action" : undefined}>
    <span className="mg-ledger-cell-label" aria-hidden="true">{label}</span>
    <div>{children}</div>
  </td>;
}

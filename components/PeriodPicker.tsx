"use client";

import clsx from "clsx";

const RANGES = [
  { days: 7, label: "7D" },
  { days: 30, label: "30D" },
  { days: 90, label: "90D" },
  { days: 365, label: "1Y" },
];

export function PeriodPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (days: number) => void;
}) {
  return (
    <div className="inline-flex rounded-lg border border-[var(--border)] bg-white p-0.5">
      {RANGES.map((r) => (
        <button
          key={r.days}
          onClick={() => onChange(r.days)}
          className={clsx(
            "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
            value === r.days
              ? "bg-emerald-deep text-ivory"
              : "text-sage-text hover:bg-ivory"
          )}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

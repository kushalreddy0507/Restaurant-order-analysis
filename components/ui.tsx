import type { ReactNode } from "react";
import clsx from "clsx";

export function Card({
  children,
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  return <div className={clsx("card", className)}>{children}</div>;
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-2">
      <div>
        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
        {subtitle ? (
          <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>
        ) : null}
      </div>
      {right}
    </div>
  );
}

export function Badge({
  children,
  tone = "gray",
}: {
  children: ReactNode;
  tone?: "gray" | "green" | "amber" | "red" | "blue" | "orange" | "purple";
}) {
  const tones: Record<string, string> = {
    gray: "bg-gray-100 text-gray-700",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    red: "bg-red-50 text-red-700",
    blue: "bg-blue-50 text-blue-700",
    orange: "bg-orange-50 text-orange-700",
    purple: "bg-purple-50 text-purple-700",
  };
  return <span className={clsx("badge", tones[tone])}>{children}</span>;
}

export const STATUS_TONE: Record<
  string,
  "gray" | "green" | "amber" | "red" | "blue" | "purple" | "orange"
> = {
  PENDING: "amber",
  PREPARING: "blue",
  SERVED: "purple",
  COMPLETED: "green",
  CANCELLED: "red",
};

export const TYPE_LABEL: Record<string, string> = {
  DINE_IN: "Dine in",
  TAKEAWAY: "Takeaway",
  DELIVERY: "Delivery",
};

export function EmptyState({
  title,
  hint,
  icon,
}: {
  title: string;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {icon ? <div className="mb-3 text-gray-300">{icon}</div> : null}
      <p className="text-sm font-medium text-gray-700">{title}</p>
      {hint ? <p className="text-xs text-gray-500 mt-1 max-w-xs">{hint}</p> : null}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={clsx(
        "inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent",
        className
      )}
    />
  );
}

export function Delta({ value }: { value: number }) {
  const positive = value >= 0;
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 text-xs font-semibold",
        positive ? "text-emerald-600" : "text-red-600"
      )}
    >
      {positive ? "▲" : "▼"} {Math.abs(value).toFixed(1)}%
      <span className="text-gray-400 font-normal">vs prev.</span>
    </span>
  );
}

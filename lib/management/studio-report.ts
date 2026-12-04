export type StudioReportFilters = { outletId: string; from: string; to: string };
export type StudioReportSettings = StudioReportFilters & {
  revenueInterval: "daily" | "monthly";
  categoryMetric: "quantity" | "revenue";
};

export function initialStudioReportSettings(): StudioReportSettings {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - 89);

  function localDate(date: Date) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  }

  return { outletId: "", from: localDate(from), to: localDate(to), revenueInterval: "daily", categoryMetric: "quantity" };
}

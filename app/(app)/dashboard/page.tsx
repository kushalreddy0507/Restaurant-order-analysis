import { DashboardView } from "@/components/DashboardView";
import { getAnalytics, type Analytics } from "@/lib/analytics";

export const metadata = { title: "Overview — Restaurant Order Analysis" };

export default async function DashboardPage() {
  let initialData: Analytics | null = null;
  try {
    // Server-render the first period so the dashboard has no blank loading state.
    initialData = await getAnalytics(30);
  } catch {
    // Fall back to the client loader if the database is unavailable.
  }
  return <DashboardView initialData={initialData} />;
}

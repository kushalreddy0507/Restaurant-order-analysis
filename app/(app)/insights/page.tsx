import { InsightsView } from "@/components/InsightsView";
import { getAnalytics, type Analytics } from "@/lib/analytics";

export const metadata = { title: "Menu insights — Restaurant Order Analysis" };

export default async function InsightsPage() {
  let initialData: Analytics | null = null;
  try {
    // Reuse the same cached analytics call as the dashboard.
    initialData = await getAnalytics(30);
  } catch {
    // Fall back to the client loader if the database is unavailable.
  }
  return <InsightsView initialData={initialData} />;
}

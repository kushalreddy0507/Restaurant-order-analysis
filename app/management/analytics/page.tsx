import type { Metadata } from "next";
import Link from "next/link";
import { StudioAnalytics } from "@/components/management/StudioAnalytics";

export const metadata: Metadata = { title: "Revenue & Analytics | Mise Restaurant Studio" };

export default function AnalyticsPage() {
  return <main className="mg-main mx-auto w-full">
    <nav className="mb-4 flex flex-wrap gap-2" aria-label="Restaurant Studio">
      <Link className="mg-btn mg-btn-ghost" href="/management">Back to Restaurant Studio</Link>
    </nav>
    <StudioAnalytics />
  </main>;
}

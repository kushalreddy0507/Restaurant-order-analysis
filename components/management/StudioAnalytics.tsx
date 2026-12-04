"use client";

import dynamic from "next/dynamic";
import { LoaderCircle } from "lucide-react";
import { RoleRoute } from "@/components/auth/RoleRoute";

const StudioAnalyticsSection = dynamic(() => import("./StudioAnalyticsSection").then((module) => module.StudioAnalyticsSection), {
  loading: () => <div className="mg-loading" role="status"><LoaderCircle size={18} /> Loading analytics…</div>,
});

export function StudioAnalytics() {
  return <RoleRoute allow={["ADMIN", "MANAGER"]} fallback={<p>Sign in with an admin or manager account to view revenue and analytics.</p>}>
    <StudioAnalyticsSection />
  </RoleRoute>;
}

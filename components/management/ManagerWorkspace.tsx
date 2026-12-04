"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import type { ManagerDemoSources } from "@/lib/management/manager-demo";
import { initialStudioReportSettings } from "@/lib/management/studio-report";

const Analytics = dynamic(() => import("./StudioAnalyticsSection").then((module) => module.StudioAnalyticsSection), { loading: () => <p role="status">Loading analytics…</p> });
const Directory = dynamic(() => import("./StudioWorkspace").then((module) => module.StudioDirectory), { loading: () => <p role="status">Loading Manage Studio…</p> });
const Orders = dynamic(() => import("./ManagerOrderLedger").then((module) => module.ManagerOrderLedger), { loading: () => <p role="status">Loading orders and payments…</p> });

const sections = [
  { id: "analytics", label: "Revenue & Analytics" },
  { id: "directory", label: "Manage Studio" },
  { id: "orders", label: "Orders & Payments" },
] as const;
type ManagerSection = (typeof sections)[number]["id"];

export function ManagerWorkspace({ canDelete, demo, onExit }: { canDelete: boolean; demo?: ManagerDemoSources; onExit?: () => void }) {
  const [section, setSection] = useState<ManagerSection>("analytics");
  const [reportSettings, setReportSettings] = useState(initialStudioReportSettings);
  return <main className="mg-main mg-manager-workspace mx-auto w-full"><div className="mg-content-page">
    <header className="mg-manager-bar">
      {demo ? <div><span className="mg-demo-badge">Sample data</span><p>Demo changes reset when you exit.</p></div> : <strong>Manager workspace</strong>}
      {demo ? <button type="button" className="mg-btn mg-btn-ghost" onClick={onExit}>Exit demo</button> : <Link className="mg-btn mg-btn-ghost" href="/management">Customer view</Link>}
    </header>
    <nav className="mg-manager-tools" aria-label="Manager tools">{sections.map((item) => <button key={item.id} type="button" className={`mg-btn ${section === item.id ? "mg-btn-primary" : "mg-btn-ghost"}`} aria-pressed={section === item.id} onClick={() => setSection(item.id)}>{item.label}</button>)}</nav>
    {section === "analytics" ? <Analytics loadAnalytics={demo?.analytics} settings={{ value: reportSettings, onChange: setReportSettings }} /> : null}
    {section === "directory" ? <div className="mg-content-page"><div className="mg-page-heading"><h1>Manage Studio</h1></div><Directory canDelete={canDelete} source={demo?.directory} /></div> : null}
    {section === "orders" ? <Orders source={demo?.orders} /> : null}
  </div></main>;
}

export function LiveManager() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  if (user?.role === "ADMIN" || user?.role === "MANAGER") return <ManagerWorkspace canDelete={user.role === "ADMIN"} />;

  async function changeAccount() {
    setLeaving(true);
    // The auth provider clears the local account even if the logout request fails.
    await logout().catch(() => undefined);
    router.replace("/management/sign-in?next=%2Fmanagement%2Fmanager");
  }

  return <main className="mg-main mx-auto w-full"><div className="mg-content-page">
    <div className="mg-page-heading"><div><h1>Manager workspace</h1><p>Live restaurant data requires a Manager or Admin account.</p></div></div>
    <div className="flex flex-wrap gap-2"><button type="button" className="mg-btn mg-btn-primary" onClick={() => void changeAccount()} disabled={leaving}>Switch account</button><Link className="mg-btn mg-btn-ghost" href="/management/manager-entry">Open manager demo</Link><Link className="mg-btn mg-btn-ghost" href="/management">Continue as customer</Link></div>
  </div></main>;
}

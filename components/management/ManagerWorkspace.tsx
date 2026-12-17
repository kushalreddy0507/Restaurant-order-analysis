"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ChartNoAxesColumn, ClipboardList, LayoutGrid, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import type { ManagerDemoSources } from "@/lib/management/manager-demo";
import { initialStudioReportSettings } from "@/lib/management/studio-report";
import styles from "./manager-workspace.module.css";

const Analytics = dynamic(() => import("./StudioAnalyticsSection").then((module) => module.StudioAnalyticsSection), { loading: () => <p role="status">Loading analytics…</p> });
const Directory = dynamic(() => import("./StudioWorkspace").then((module) => module.StudioDirectory), { loading: () => <p role="status">Loading Manage Studio…</p> });
const Orders = dynamic(() => import("./ManagerOrderLedger").then((module) => module.ManagerOrderLedger), { loading: () => <p role="status">Loading orders and payments…</p> });
const Operations = dynamic(() => import("./ManagerOperations").then((module) => module.ManagerOperations), { loading: () => <p role="status">Loading guest and stock tools…</p> });

const sections = [
  { id: "analytics", label: "Revenue & Analytics", Icon: ChartNoAxesColumn },
  { id: "directory", label: "Manage Studio", Icon: LayoutGrid },
  { id: "orders", label: "Orders & Payments", Icon: ClipboardList },
  { id: "operations", label: "Guest & Stock", Icon: Users },
] as const;
type ManagerSection = (typeof sections)[number]["id"];

export function ManagerWorkspace({ canDelete, demo, onExit }: { canDelete: boolean; demo?: ManagerDemoSources; onExit?: () => void }) {
  const [section, setSection] = useState<ManagerSection>("analytics");
  const [reportSettings, setReportSettings] = useState(initialStudioReportSettings);
  return (
    <main className={styles.shell}>
      <header className={styles.masthead}>
        <div className={styles.frame}>
          <div className={styles.topline}>
            <div className={styles.brand}>
              <span className={styles.mark} aria-hidden="true">m</span>
              <span><strong>mise<span>.</span></strong><small>Restaurant Studio</small></span>
            </div>
            {demo ? (
              <button type="button" className={`mg-btn ${styles.exit}`} onClick={onExit}>Exit demo</button>
            ) : (
              <Link className={`mg-btn ${styles.exit}`} href="/management">Customer view</Link>
            )}
          </div>
          <div className={styles.intro}>
            <strong className={styles.title}>Manager workspace</strong>
            {demo ? <p className={styles.demoNote}><span className="mg-demo-badge">Sample data</span> Demo changes reset when you exit.</p> : null}
          </div>
          <nav className={`${styles.tools} mg-manager-tools`} aria-label="Manager tools">
            {sections.map(({ id, label, Icon }) => (
              <button key={id} type="button" className="mg-btn" aria-pressed={section === id} onClick={() => setSection(id)}>
                <Icon size={17} aria-hidden="true" /> {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <div className={`${styles.frame} ${styles.content}`}>
        {section === "analytics" ? <Analytics loadAnalytics={demo?.analytics} settings={{ value: reportSettings, onChange: setReportSettings }} /> : null}
        {section === "directory" ? <div className="mg-content-page"><div className="mg-page-heading"><h1>Manage Studio</h1></div><Directory canDelete={canDelete} source={demo?.directory} /></div> : null}
        {section === "orders" ? <Orders source={demo?.orders} /> : null}
        {section === "operations" ? <Operations demo={Boolean(demo)} /> : null}
      </div>
    </main>
  );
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

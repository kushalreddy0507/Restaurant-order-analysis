import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, Utensils } from "lucide-react";
import { AuthFrame } from "@/components/auth/AuthFrame";

export const metadata: Metadata = { title: "Choose how to sign in | Mise Restaurant Studio" };

export default function EntryPage() {
  return <AuthFrame eyebrow="RESTAURANT STUDIO" title="Welcome to Mise" detail="Choose a workspace to get started.">
    <nav className="mt-5 grid gap-3" aria-label="Workspace options">
      <Link className="mg-btn mg-btn-primary mg-entry-choice" href="/management/manager-entry" aria-labelledby="manager-entry-title" aria-describedby="manager-entry-summary">
        <BarChart3 size={18} aria-hidden="true" />
        <span><strong id="manager-entry-title">Manager workspace</strong><small id="manager-entry-summary">Try the demo or sign in for live data.</small></span>
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
      <Link className="mg-btn mg-btn-ghost mg-entry-choice" href="/management/sign-in" aria-labelledby="customer-entry-title" aria-describedby="customer-entry-summary">
        <Utensils size={18} aria-hidden="true" />
        <span><strong id="customer-entry-title">Customer sign-in</strong><small id="customer-entry-summary">Order food, book a table, or view your orders.</small></span>
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </nav>
  </AuthFrame>;
}

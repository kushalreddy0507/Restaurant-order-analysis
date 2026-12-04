import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, Utensils } from "lucide-react";
import { AuthFrame } from "@/components/auth/AuthFrame";

export const metadata: Metadata = { title: "Choose how to sign in | Mise Restaurant Studio" };

export default function EntryPage() {
  return <AuthFrame eyebrow="RESTAURANT STUDIO" title="Welcome to Mise" detail="Choose how you want to use Restaurant Studio.">
    <nav className="mt-5 grid gap-3" aria-label="Sign-in options">
      <Link className="mg-btn mg-btn-primary w-full justify-between" href="/management/manager-entry"><BarChart3 size={18} /> Sign in as Manager <ArrowRight size={16} /></Link>
      <Link className="mg-btn mg-btn-ghost w-full justify-between" href="/management/sign-in"><Utensils size={18} /> Sign in as Customer <ArrowRight size={16} /></Link>
    </nav>
  </AuthFrame>;
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight, ChartNoAxesColumn, Utensils } from "lucide-react";
import { MiseStories } from "./MiseStories";
import styles from "./welcome.module.css";

export const metadata: Metadata = {
  title: "Choose how to sign in | Mise Restaurant Studio",
  description: "Reserve a table, order a meal, or open your restaurant’s management workspace.",
};

export default function EntryPage() {
  return (
    <main className={styles.page}>
      <div className={styles.hero}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <span className={styles.mark} aria-hidden="true">m</span>
            <span><strong>mise<span>.</span></strong><small>Restaurant Studio</small></span>
          </div>
          <a className={styles.aboutLink} href="#about-mise">About Mise <ArrowDown size={16} aria-hidden="true" /></a>
        </header>

        <picture className={styles.diningRoom}>
          <source media="(max-width: 760px)" srcSet="/mise/dining-room-mobile.webp" />
          {/* The WebP files are already sized and compressed for this layout. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mise/dining-room.webp" alt="" width={1920} height={1080} fetchPriority="high" />
        </picture>

        <div className={styles.welcome}>
          <span className="mg-kicker">RESTAURANT STUDIO</span>
          <h1>Welcome to Mise</h1>
          <p className="mg-auth-detail">Choose a workspace to get started.</p>
          <nav className={styles.actions} aria-label="Choose your workspace">
            <Link className={`mg-btn mg-entry-choice ${styles.primary}`} href="/management/sign-in" aria-labelledby="customer-entry-title" aria-describedby="customer-entry-summary">
              <Utensils size={18} aria-hidden="true" />
              <span><strong id="customer-entry-title">Customer sign-in</strong><small id="customer-entry-summary">Order food, book a table, or view your orders.</small></span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className={`mg-btn mg-entry-choice ${styles.secondary}`} href="/management/manager-entry" aria-labelledby="manager-entry-title" aria-describedby="manager-entry-summary">
              <ChartNoAxesColumn size={18} aria-hidden="true" />
              <span><strong id="manager-entry-title">Manager workspace</strong><small id="manager-entry-summary">Try the demo or sign in for live data.</small></span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </div>

      <MiseStories />
    </main>
  );
}

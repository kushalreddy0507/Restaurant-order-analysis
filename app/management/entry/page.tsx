import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight, ChartNoAxesColumn, Utensils } from "lucide-react";
import { MiseStories } from "./MiseStories";
import styles from "./welcome.module.css";

export const metadata: Metadata = {
  title: "Mise Restaurant Studio",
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
          <h1>There’s a place<br /> <em>at the table.</em></h1>
          <p>Find a table, order something good, or run the restaurant behind it all.</p>
          <nav className={styles.actions} aria-label="Choose your workspace">
            <Link className={styles.primary} href="/management/sign-in">
              <Utensils size={17} aria-hidden="true" /> Customer sign-in <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className={styles.secondary} href="/management/manager-entry">
              <ChartNoAxesColumn size={17} aria-hidden="true" /> Manager workspace <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </div>

      <MiseStories />
    </main>
  );
}

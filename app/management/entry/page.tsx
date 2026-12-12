import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight, ChartNoAxesColumn, Utensils } from "lucide-react";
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

      <section className={styles.about} id="about-mise" aria-labelledby="about-mise-title">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.kitchen} src="/mise/kitchen-pass.webp" alt="A chef finishing a plated dish at the kitchen pass" width={1200} height={800} loading="lazy" />
        <div className={styles.aboutCopy}>
          <h2 id="about-mise-title">From the dining room to the back office.</h2>
          <dl>
            <div>
              <dt>For diners</dt>
              <dd>Choose a restaurant, reserve a table, or order for pickup or delivery.</dd>
            </div>
            <div>
              <dt>For managers</dt>
              <dd>Manage menus, reservations, orders, and payments. See how your restaurant is doing with revenue reports and sales analytics.</dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}

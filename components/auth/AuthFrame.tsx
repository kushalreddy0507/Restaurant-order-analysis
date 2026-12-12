import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import styles from "./auth-frame.module.css";

export function AuthFrame({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <Link href="/management/entry" className={styles.brand} aria-label="Mise Restaurant Studio home">mise<span>.</span></Link>
        <Link href="/management/entry" className={styles.homeLink}><ArrowLeft size={16} aria-hidden="true" /> Back to Mise</Link>
      </header>
      <section className={styles.formCard} aria-labelledby="mise-auth-title">
        <h1 id="mise-auth-title">{title}</h1>
        <p className={styles.detail}>{detail}</p>
        {children}
      </section>
      <div className={styles.photo} aria-hidden="true">
        <Image src="/mise/dining-table-hero.webp" alt="" fill sizes="100vw" unoptimized />
      </div>
    </main>
  );
}

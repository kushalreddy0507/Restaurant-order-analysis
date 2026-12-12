"use client";

import { ArrowUpRight, ChartNoAxesColumn, ChevronDown, Menu, Search, ShoppingBag, Utensils, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import styles from "./welcome.module.css";

const links = [
  { label: "Home", href: "#home", description: "Mise Restaurant Studio" },
  { label: "Pages", href: "#about-mise", description: "About Mise and how it works" },
  { label: "Shop", href: "#shop", description: "Browse the menu and order food" },
  { label: "Events", href: "#events", description: "Book a table for a group or a celebration" },
  { label: "Blog", href: "#blog", description: "Dining stories and ideas for your next meal" },
  { label: "Recipes", href: "#recipes", description: "Lemon and herb potatoes, tomato and basil toast" },
  { label: "Elements", href: "#elements", description: "Dine in, takeaway, pickup and delivery" },
  { label: "Features", href: "#features", description: "Manager workspace, orders and revenue analytics" },
];

type Panel = "navigation" | "language" | "cart" | "search";

export function EntryHeader() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [query, setQuery] = useState("");
  const header = useRef<HTMLElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const loginButton = useRef<HTMLButtonElement>(null);
  const loginDialog = useRef<HTMLDialogElement>(null);
  const customerLink = useRef<HTMLAnchorElement>(null);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const results = links.filter(({ label, description }) => words.every((word) => `${label} ${description}`.toLowerCase().includes(word)));

  useEffect(() => {
    if (!panel) return;
    if (panel === "search") searchField.current?.focus();
    if (panel === "navigation") navigation.current?.querySelector("a")?.focus();

    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setPanel(null);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setPanel(null);
      trigger.current?.focus();
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [panel]);

  function toggle(next: Panel, event: MouseEvent<HTMLButtonElement>) {
    trigger.current = event.currentTarget;
    setPanel(panel === next ? null : next);
  }

  function openLogin() {
    setPanel(null);
    loginDialog.current?.showModal();
    customerLink.current?.focus();
  }

  return (
    <header ref={header} className={styles.header}>
      <div className={styles.headerInner}>
        <a className={styles.brand} href="#home" aria-label="Mise Restaurant Studio home" onClick={() => setPanel(null)}>
          <strong>mise<span>.</span></strong>
          <small>Restaurant Studio</small>
        </a>
        <nav ref={navigation} id="mise-navigation" className={`${styles.navigation} ${panel === "navigation" ? styles.navigationOpen : ""}`} aria-label="Main navigation">
          {links.map(({ label, href }) => <a key={href} href={href} onClick={() => setPanel(null)}>{label}</a>)}
        </nav>
        <div className={styles.tools} aria-label="Site tools">
          <button type="button" className={styles.utility} onClick={(event) => toggle("language", event)} aria-label="Language: English" aria-expanded={panel === "language"} aria-controls="mise-language">
            <span className={styles.fullLanguage}>English</span><span className={styles.shortLanguage}>EN</span><ChevronDown size={13} aria-hidden="true" />
          </button>
          <button type="button" className={styles.utility} onClick={(event) => toggle("cart", event)} aria-label="Cart" aria-expanded={panel === "cart"} aria-controls="mise-cart">
            <ShoppingBag size={18} aria-hidden="true" />
          </button>
          <button type="button" className={styles.utility} onClick={(event) => toggle("search", event)} aria-label="Search" aria-expanded={panel === "search"} aria-controls="mise-search">
            <Search size={18} aria-hidden="true" />
          </button>
          <button ref={loginButton} type="button" className={`${styles.utility} ${styles.login}`} onClick={openLogin} aria-haspopup="dialog" aria-controls="mise-login">
            Login <ChevronDown size={14} aria-hidden="true" />
          </button>
          <button type="button" className={`${styles.utility} ${styles.menuToggle}`} onClick={(event) => toggle("navigation", event)} aria-label={panel === "navigation" ? "Close navigation" : "Open navigation"} aria-expanded={panel === "navigation"} aria-controls="mise-navigation">
            {panel === "navigation" ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>

        <dialog
          id="mise-login"
          ref={loginDialog}
          className={styles.loginDialog}
          aria-labelledby="mise-login-title"
          onClose={() => loginButton.current?.focus()}
          onClick={(event) => { if (event.target === event.currentTarget) loginDialog.current?.close(); }}
        >
          <div className={styles.loginContent}>
            <div className={styles.loginHeading}>
              <h2 id="mise-login-title">Choose how to sign in</h2>
              <button type="button" className={styles.utility} aria-label="Close sign-in choices" onClick={() => loginDialog.current?.close()}><X size={22} aria-hidden="true" /></button>
            </div>
            <div className={styles.loginChoices}>
              <Link ref={customerLink} href="/management/sign-in" aria-labelledby="mise-customer-title" aria-describedby="mise-customer-detail" onClick={() => loginDialog.current?.close()}>
                <Utensils size={22} aria-hidden="true" />
                <span><strong id="mise-customer-title">Customer</strong><small id="mise-customer-detail">Book a table or order food.</small></span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
              <Link href="/management/sign-in?next=%2Fmanagement%2Fmanager" aria-labelledby="mise-manager-title" aria-describedby="mise-manager-detail" onClick={() => loginDialog.current?.close()}>
                <ChartNoAxesColumn size={22} aria-hidden="true" />
                <span><strong id="mise-manager-title">Manager</strong><small id="mise-manager-detail">Manage your restaurant.</small></span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </dialog>
        <div id="mise-language" className={styles.panel} hidden={panel !== "language"}>
          <span className={styles.panelLabel}>Language</span>
          <button type="button" onClick={() => { setPanel(null); trigger.current?.focus(); }} aria-current="true">English</button>
        </div>
        <div id="mise-cart" className={styles.panel} hidden={panel !== "cart"}>
          <span className={styles.panelLabel}>Cart</span>
          <p>View your cart in the customer workspace.</p>
          <Link href="/management/sign-in" onClick={() => setPanel(null)}>Open ordering</Link>
        </div>
        <div id="mise-search" className={styles.panel} hidden={panel !== "search"}>
          <label className={styles.panelLabel} htmlFor="mise-search-query">Search this page</label>
          <input id="mise-search-query" ref={searchField} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
          {results.length ? (
            <ul className={styles.searchResults}>
              {results.map(({ label, href, description }) => (
                <li key={href}><a href={href} onClick={() => setPanel(null)}>{label}<small>{description}</small></a></li>
              ))}
            </ul>
          ) : <p role="status">No matching sections.</p>}
        </div>
      </div>
    </header>
  );
}

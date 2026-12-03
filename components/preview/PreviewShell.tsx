"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import {
  ArrowDownToLine,
  Bell,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  FileUp,
  LayoutDashboard,
  MapPin,
  Search,
  Settings2,
  Utensils,
} from "lucide-react";

const navigation = [
  { label: "Overview", href: "/preview", icon: LayoutDashboard },
  { label: "Import data", href: "/preview/imports", icon: FileUp },
  { label: "Orders", href: "/preview#orders", icon: ArrowDownToLine },
  { label: "Menu performance", href: "/preview#menu-performance", icon: Utensils },
];

export function PreviewShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isImportPage = pathname.startsWith("/preview/imports");

  return (
    <div className="preview-app min-h-screen bg-ivory text-ink">
      <aside className="preview-sidebar fixed inset-y-0 left-0 z-30 hidden w-[250px] flex-col border-r border-line bg-white lg:flex">
        <Link href="/preview" className="flex h-[76px] items-center gap-3 px-6">
          <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-emerald-deep text-ivory shadow-sm">
            <ChartNoAxesCombined size={20} strokeWidth={2.1} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13px] font-bold tracking-[-0.02em]">Restaurant</span>
            <span className="block text-[12px] font-medium text-sage-text">Order Analysis</span>
          </span>
        </Link>

        <div className="mx-4 mt-4 rounded-2xl border border-line bg-white p-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-cream text-emerald">
              <MapPin size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold">The Garden Bistro</span>
              <span className="mt-0.5 block text-[10px] text-sage-text">Sample workspace</span>
            </span>
            <ChevronDown size={14} className="text-sage-text" />
          </div>
        </div>

        <nav className="mt-7 flex-1 px-4" aria-label="Main navigation">
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-sage-text">Workspace</p>
          <div className="space-y-1">
            {navigation.map(({ label, href, icon: Icon }) => {
              const active = href === "/preview" ? pathname === "/preview" : isImportPage && href === "/preview/imports";
              return (
                <Link
                  key={label}
                  href={href}
                  className={clsx(
                    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition-colors",
                    active
                      ? "bg-cream font-semibold text-emerald"
                      : "font-medium text-sage-text hover:bg-ivory hover:text-ink",
                  )}
                >
                  <Icon size={17} strokeWidth={1.9} />
                  {label}
                  {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-light" />}
                </Link>
              );
            })}
          </div>

          <p className="mb-2 mt-8 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-sage-text">Manage</p>
          <Link href="/preview#reports" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-sage-text transition-colors hover:bg-ivory hover:text-ink">
            <ArrowDownToLine size={17} strokeWidth={1.9} />
            Reports
          </Link>
          <Link href="/preview#help" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-sage-text transition-colors hover:bg-ivory hover:text-ink">
            <CircleHelp size={17} strokeWidth={1.9} />
            Help center
          </Link>
        </nav>

        <div className="mx-4 mb-4 rounded-2xl bg-emerald-deep p-4 text-ivory">
          <div className="flex items-center gap-2 text-ivory">
            <Settings2 size={15} />
            <span className="text-[10px] font-bold uppercase tracking-[0.12em]">Built for clarity</span>
          </div>
          <p className="mt-2 text-[12px] font-semibold">Your next best decision starts here.</p>
          <p className="mt-1 text-[10px] leading-relaxed text-ivory/85">Bring order data together and spot the patterns behind every service.</p>
        </div>
      </aside>

      <div className="lg:pl-[250px]">
        <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur-xl">
          <div className="mx-auto flex h-[66px] max-w-[1500px] items-center justify-between gap-4 px-4 sm:px-7 xl:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/preview" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-deep text-ivory lg:hidden">
                <ChartNoAxesCombined size={18} />
              </Link>
              <div className="hidden min-w-0 sm:block">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sage-text">Workspace / {isImportPage ? "Data imports" : "Analytics"}</p>
                <p className="mt-0.5 truncate text-[13px] font-semibold text-ink">{isImportPage ? "Import center" : "Restaurant performance"}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden h-9 w-[210px] items-center gap-2 rounded-xl border border-line bg-white px-3 md:flex">
                <Search size={15} className="text-sage-text" />
                <span className="text-xs text-sage-text">Search anything</span>
                <kbd className="ml-auto rounded border border-line bg-white px-1.5 py-0.5 text-[9px] text-sage-text">⌘ K</kbd>
              </div>
              <button type="button" aria-label="Notifications" className="relative grid h-9 w-9 place-items-center rounded-xl border border-line text-sage-text transition hover:bg-ivory">
                <Bell size={16} />
                <span className="absolute right-[8px] top-[7px] h-1.5 w-1.5 rounded-full bg-champagne-light ring-2 ring-white" />
              </button>
              <div className="flex items-center gap-2 border-l border-line pl-3 sm:pl-4">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-cream text-[11px] font-bold text-sage-text">RA</span>
                <span className="hidden sm:block">
                  <span className="block text-[11px] font-semibold">Restaurant Admin</span>
                  <span className="block text-[10px] text-sage-text">Demo account</span>
                </span>
                <ChevronDown size={13} className="hidden text-sage-text sm:block" />
              </div>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-line px-3 py-2 lg:hidden" aria-label="Mobile navigation">
            {navigation.slice(0, 2).map(({ label, href, icon: Icon }) => (
              <Link key={label} href={href} className={clsx("flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium", (href === "/preview" ? pathname === href : isImportPage) ? "bg-cream text-emerald" : "text-sage-text")}>
                <Icon size={14} />{label}
              </Link>
            ))}
          </nav>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8 xl:px-10">
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-line bg-ivory px-3.5 py-2.5 text-[11px] text-sage-text">
            <span><strong className="font-semibold">Preview workspace</strong><span className="hidden sm:inline"> · Sample figures are for layout review and are not connected to your database.</span></span>
            <Link href="/login" className="shrink-0 font-semibold text-emerald hover:underline">Sign in to the app →</Link>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

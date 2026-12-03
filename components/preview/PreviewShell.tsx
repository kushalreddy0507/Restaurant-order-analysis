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
    <div className="preview-app min-h-screen bg-[#f5f7f5] text-[#18211e]">
      <aside className="preview-sidebar fixed inset-y-0 left-0 z-30 hidden w-[250px] flex-col border-r border-[#e7ece8] bg-white lg:flex">
        <Link href="/preview" className="flex h-[76px] items-center gap-3 px-6">
          <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#163d31] text-[#d8f1df] shadow-sm">
            <ChartNoAxesCombined size={20} strokeWidth={2.1} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13px] font-bold tracking-[-0.02em]">Restaurant</span>
            <span className="block text-[12px] font-medium text-[#718079]">Order Analysis</span>
          </span>
        </Link>

        <div className="mx-4 mt-4 rounded-2xl border border-[#edf0ed] bg-[#fafcfb] p-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#e7f3ec] text-[#287153]">
              <MapPin size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold">The Garden Bistro</span>
              <span className="mt-0.5 block text-[10px] text-[#86918b]">Sample workspace</span>
            </span>
            <ChevronDown size={14} className="text-[#849089]" />
          </div>
        </div>

        <nav className="mt-7 flex-1 px-4" aria-label="Main navigation">
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa49e]">Workspace</p>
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
                      ? "bg-[#eaf4ed] font-semibold text-[#205b43]"
                      : "font-medium text-[#69756e] hover:bg-[#f5f8f5] hover:text-[#26342d]",
                  )}
                >
                  <Icon size={17} strokeWidth={1.9} />
                  {label}
                  {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#2f805a]" />}
                </Link>
              );
            })}
          </div>

          <p className="mb-2 mt-8 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa49e]">Manage</p>
          <Link href="/preview#reports" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-[#69756e] transition-colors hover:bg-[#f5f8f5] hover:text-[#26342d]">
            <ArrowDownToLine size={17} strokeWidth={1.9} />
            Reports
          </Link>
          <Link href="/preview#help" className="mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-[#69756e] transition-colors hover:bg-[#f5f8f5] hover:text-[#26342d]">
            <CircleHelp size={17} strokeWidth={1.9} />
            Help center
          </Link>
        </nav>

        <div className="mx-4 mb-4 rounded-2xl bg-[#173d31] p-4 text-white">
          <div className="flex items-center gap-2 text-[#c3e8d1]">
            <Settings2 size={15} />
            <span className="text-[10px] font-bold uppercase tracking-[0.12em]">Built for clarity</span>
          </div>
          <p className="mt-2 text-[12px] font-semibold">Your next best decision starts here.</p>
          <p className="mt-1 text-[10px] leading-relaxed text-white/60">Bring order data together and spot the patterns behind every service.</p>
        </div>
      </aside>

      <div className="lg:pl-[250px]">
        <header className="sticky top-0 z-20 border-b border-[#e9eeea] bg-white/90 backdrop-blur-xl">
          <div className="mx-auto flex h-[66px] max-w-[1500px] items-center justify-between gap-4 px-4 sm:px-7 xl:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/preview" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#173d31] text-[#d8f1df] lg:hidden">
                <ChartNoAxesCombined size={18} />
              </Link>
              <div className="hidden min-w-0 sm:block">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#89948d]">Workspace / {isImportPage ? "Data imports" : "Analytics"}</p>
                <p className="mt-0.5 truncate text-[13px] font-semibold text-[#29362f]">{isImportPage ? "Import center" : "Restaurant performance"}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden h-9 w-[210px] items-center gap-2 rounded-xl border border-[#e8ede9] bg-[#fbfcfb] px-3 md:flex">
                <Search size={15} className="text-[#9ba59e]" />
                <span className="text-xs text-[#a1aaa4]">Search anything</span>
                <kbd className="ml-auto rounded border border-[#e8ece8] bg-white px-1.5 py-0.5 text-[9px] text-[#9ba59e]">⌘ K</kbd>
              </div>
              <button type="button" aria-label="Notifications" className="relative grid h-9 w-9 place-items-center rounded-xl border border-[#e9eeea] text-[#728078] transition hover:bg-[#f7f9f7]">
                <Bell size={16} />
                <span className="absolute right-[8px] top-[7px] h-1.5 w-1.5 rounded-full bg-[#d67b4b] ring-2 ring-white" />
              </button>
              <div className="flex items-center gap-2 border-l border-[#e9eeea] pl-3 sm:pl-4">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[#e8f1ec] text-[11px] font-bold text-[#37664e]">RA</span>
                <span className="hidden sm:block">
                  <span className="block text-[11px] font-semibold">Restaurant Admin</span>
                  <span className="block text-[10px] text-[#89948d]">Demo account</span>
                </span>
                <ChevronDown size={13} className="hidden text-[#87928b] sm:block" />
              </div>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-[#f1f3f1] px-3 py-2 lg:hidden" aria-label="Mobile navigation">
            {navigation.slice(0, 2).map(({ label, href, icon: Icon }) => (
              <Link key={label} href={href} className={clsx("flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium", (href === "/preview" ? pathname === href : isImportPage) ? "bg-[#eaf4ed] text-[#205b43]" : "text-[#748078]")}>
                <Icon size={14} />{label}
              </Link>
            ))}
          </nav>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8 xl:px-10">
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#e6efe8] bg-[#f0f7f1] px-3.5 py-2.5 text-[11px] text-[#52715d]">
            <span><strong className="font-semibold">Preview workspace</strong><span className="hidden sm:inline"> · Sample figures are for layout review and are not connected to your database.</span></span>
            <Link href="/login" className="shrink-0 font-semibold text-[#286345] hover:underline">Sign in to the app →</Link>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

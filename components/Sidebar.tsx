"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  UtensilsCrossed,
  ReceiptText,
  Sparkles,
  FileUp,
  LogOut,
  CircleUserRound,
} from "lucide-react";
import clsx from "clsx";
import type { SessionUser } from "@/lib/auth";

const links = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/orders", label: "Orders", icon: ReceiptText },
  { href: "/imports", label: "Import data", icon: FileUp },
  { href: "/menu", label: "Menu", icon: UtensilsCrossed },
  { href: "/insights", label: "Menu insights", icon: Sparkles },
];

export function Sidebar({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-[#0f1419] text-white md:flex">
      <div className="flex items-center gap-2.5 px-5 h-16 shrink-0">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#ea580c] shadow-lg shadow-orange-900/30">
          <UtensilsCrossed size={18} strokeWidth={2.4} />
        </div>
        <div className="leading-tight">
          <p className="text-[15px] font-semibold tracking-tight">Mise</p>
          <p className="text-[10px] uppercase tracking-[0.14em] text-white/40">
            Restaurant analytics
          </p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-3 space-y-1">
        {links.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-white/10 text-white font-medium"
                  : "text-white/60 hover:bg-white/5 hover:text-white"
              )}
            >
              <Icon size={17} strokeWidth={2} />
              {label}
              {active ? (
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#ea580c]" />
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="mx-3 mb-3 rounded-xl bg-white/5 p-3">
        <div className="flex items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10">
            <CircleUserRound size={16} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">{user.name}</p>
            <p className="truncate text-[10px] text-white/45">{user.role}</p>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            className="rounded-md p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}

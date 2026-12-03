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
} from "lucide-react";
import clsx from "clsx";
import type { SessionUser } from "@/lib/auth";

const links = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/orders", label: "Orders", icon: ReceiptText },
  { href: "/imports", label: "Imports", icon: FileUp },
  { href: "/menu", label: "Menu", icon: UtensilsCrossed },
  { href: "/insights", label: "Insights", icon: Sparkles },
];

export function MobileNav({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-white/95 backdrop-blur md:hidden">
      <div className="flex h-12 items-center justify-between px-3">
        <div className="flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-lg bg-[#ea580c] text-white">
            <UtensilsCrossed size={14} strokeWidth={2.4} />
          </div>
          <span className="text-sm font-semibold">Mise</span>
          <span className="text-[10px] uppercase tracking-wider text-gray-400">
            {user.role}
          </span>
        </div>
        <button
          onClick={logout}
          className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          title="Sign out"
        >
          <LogOut size={16} />
        </button>
      </div>
      <nav className="flex overflow-x-auto px-2 pb-1.5">
        {links.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium",
                active
                  ? "bg-[#fff4ec] text-[#c2410c]"
                  : "text-gray-500 hover:bg-gray-50"
              )}
            >
              <Icon size={14} />
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "./AuthContext";

const PUBLIC_AUTH_PATHS = ["/management/sign-in", "/management/register", "/management/forgot-password", "/management/reset-password"];
const PUBLIC_ENTRY_PATHS = ["/management/entry", "/management/manager-entry"];
const SIGNED_IN_DESTINATIONS = ["/management", "/management/analytics", "/management/workspace", "/management/manager"];

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const publicAuthPage = PUBLIC_AUTH_PATHS.includes(pathname);
  const publicPage = publicAuthPage || PUBLIC_ENTRY_PATHS.includes(pathname);

  useEffect(() => {
    if (!loading && !user && !publicPage) router.replace(pathname === "/management" ? "/management/entry" : `/management/sign-in?next=${encodeURIComponent(pathname)}`);
    if (!loading && user && publicAuthPage) {
      const next = pathname === "/management/sign-in" ? new URLSearchParams(window.location.search).get("next") : null;
      router.replace(SIGNED_IN_DESTINATIONS.find((destination) => destination === next) ?? "/management");
    }
  }, [loading, user, publicPage, publicAuthPage, pathname, router]);

  if (publicPage) return children;
  if (loading || !user) return <div className="mg-loading"><LoaderCircle size={24} /><span>Preparing your table…</span></div>;
  return children;
}

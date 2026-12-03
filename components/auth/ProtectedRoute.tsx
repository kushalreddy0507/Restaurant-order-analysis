"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "./AuthContext";

const PUBLIC_PATHS = ["/management/sign-in", "/management/register", "/management/forgot-password", "/management/reset-password"];

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const publicPage = PUBLIC_PATHS.includes(pathname);

  useEffect(() => {
    if (!loading && !user && !publicPage) router.replace(`/management/sign-in?next=${encodeURIComponent(pathname)}`);
    if (!loading && user && publicPage) router.replace("/management");
  }, [loading, user, publicPage, pathname, router]);

  if (publicPage) return children;
  if (loading || !user) return <div className="mg-loading"><LoaderCircle size={24} /><span>Preparing your table…</span></div>;
  return children;
}

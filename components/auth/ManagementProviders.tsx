"use client";

import type { ReactNode } from "react";
import { AuthProvider } from "./AuthContext";
import { ProtectedRoute } from "./ProtectedRoute";

export function ManagementProviders({ children }: { children: ReactNode }) {
  return <AuthProvider><ProtectedRoute>{children}</ProtectedRoute></AuthProvider>;
}

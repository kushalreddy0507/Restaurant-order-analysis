"use client";

import type { ReactNode } from "react";
import type { AuthRole } from "./AuthContext";
import { useAuth } from "./AuthContext";

export function RoleRoute({ allow, children, fallback = null }: { allow: AuthRole[]; children: ReactNode; fallback?: ReactNode }) {
  const { user } = useAuth();
  return user && allow.includes(user.role) ? children : fallback;
}

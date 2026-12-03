import type { ReactNode } from "react";
import "./management.css";
import "./luxury-theme.css";
import { ManagementProviders } from "@/components/auth/ManagementProviders";

export default function ManagementLayout({ children }: { children: ReactNode }) {
  return <ManagementProviders>{children}</ManagementProviders>;
}

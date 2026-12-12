import type { ReactNode } from "react";
import "./management.css";
import "./luxury-theme.css";
import "./mise-theme.css";
import { ManagementProviders } from "@/components/auth/ManagementProviders";

export default function ManagementLayout({ children }: { children: ReactNode }) {
  return <div className="mise-theme"><ManagementProviders>{children}</ManagementProviders></div>;
}

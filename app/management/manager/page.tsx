import type { Metadata } from "next";
import { LiveManager } from "@/components/management/ManagerWorkspace";

export const metadata: Metadata = { title: "Manager workspace | Mise Restaurant Studio" };

export default function ManagerPage() {
  return <LiveManager />;
}

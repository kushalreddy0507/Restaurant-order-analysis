import type { Metadata } from "next";
import { StudioWorkspace } from "@/components/management/StudioWorkspace";

export const metadata: Metadata = { title: "Manage Studio | Mise Restaurant Studio" };

export default function WorkspacePage() {
  return <StudioWorkspace />;
}

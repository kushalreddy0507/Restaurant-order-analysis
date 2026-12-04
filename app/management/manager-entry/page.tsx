import type { Metadata } from "next";
import { ManagerEntry } from "@/components/management/ManagerEntry";

export const metadata: Metadata = { title: "Manager access | Mise Restaurant Studio" };

export default function ManagerEntryPage() {
  return <ManagerEntry />;
}

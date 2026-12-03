import type { ReactNode } from "react";
import { PreviewShell } from "@/components/preview/PreviewShell";

export default function PreviewLayout({ children }: { children: ReactNode }) {
  return <PreviewShell>{children}</PreviewShell>;
}

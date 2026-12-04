"use client";

import { useState } from "react";
import { createManagerDemo } from "@/lib/management/manager-demo";
import { ManagerWorkspace } from "./ManagerWorkspace";

export function ManagerDemo({ onExit }: { onExit: () => void }) {
  const [demo] = useState(createManagerDemo);
  return <ManagerWorkspace canDelete demo={demo} onExit={onExit} />;
}

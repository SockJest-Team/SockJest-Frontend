"use client";

import { useEffect } from "react";
import { verificarApiAlArrancar } from "@/api/config/api-failover";

export function FailoverProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    void verificarApiAlArrancar();
  }, []);

  return <>{children}</>;
}

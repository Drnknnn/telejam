"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

/** Hält Zuschauerzahlen und Live-Status aktuell. In Lobbys läuft das schon über die Live-Verbindung. */
export function AutoRefresh() {
  const router = useRouter();
  const active = !/^\/(s|planen|einstellungen)(\/|$)/.test(usePathname());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), 20_000);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
}

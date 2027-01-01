"use client";

import { Check } from "lucide-react";
import { usePlugin } from "./lobby/use-plugin";

export function PluginStatus() {
  const { installed } = usePlugin();
  if (!installed) return null;
  return (
    <p className="mb-8 flex items-center gap-3 rounded-xl bg-violet-deep px-5 py-4 font-semibold">
      <Check className="size-5 text-lilac" /> Das Plugin ist aktiv. Du kannst loslegen.
    </p>
  );
}

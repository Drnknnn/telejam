import { Sign } from "@flickmates/shared/react";
import { Lock } from "lucide-react";

export function LiveBadge({ viewers }: { viewers?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-live px-2 py-0.5 text-sm font-bold text-white">
      <Sign name="live" className="size-2.5" />
      Live{viewers ? <span className="font-medium">· {viewers.toLocaleString("de-DE")} im Jam</span> : null}
    </span>
  );
}

/** Stichwort oder Genre als kleiner Aufkleber */
export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-raised px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-text/85">{children}</span>;
}

export function PrivateTag() {
  return (
    <Tag>
      <span className="inline-flex items-center gap-1">
        <Lock aria-hidden className="size-3" /> Privat
      </span>
    </Tag>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-12 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="mt-2 text-muted">{children}</div>}
    </div>
  );
}

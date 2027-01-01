"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/verwaltung/meldungen", label: "Meldungen" },
  { href: "/verwaltung/konten", label: "Konten" },
  { href: "/verwaltung/dauerkino", label: "Dauerkino", adminOnly: true },
  { href: "/verwaltung/verlauf", label: "Verlauf" },
];

export function StaffNav({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Verwaltung" className="segment mt-6 mb-10">
      {TABS.filter((t) => admin || !t.adminOnly).map(({ href, label }) => (
        <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined} className="choice">
          {label}
        </Link>
      ))}
    </nav>
  );
}

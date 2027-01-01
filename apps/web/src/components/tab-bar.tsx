"use client";

import { Compass, House, LogIn, Plus, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Hauptmenü am unteren Rand, nur am Handy. In der Lobby gehört der Platz dem Chat. */
export function TabBar({ username }: { username: string | null }) {
  const path = usePathname();
  const tabs = [
    { href: "/", label: "Start", Icon: House },
    { href: "/stoebern", label: "Stöbern", Icon: Compass },
    ...(username
      ? [
          { href: "/planen", label: "Planen", Icon: Plus },
          { href: `/u/${username}`, label: "Profil", Icon: User },
        ]
      : [{ href: "/login", label: "Anmelden", Icon: LogIn }]),
  ];
  return (
    <nav
      aria-label="Hauptmenü"
      className="sticky bottom-0 z-40 flex border-t border-line bg-night pb-[env(safe-area-inset-bottom)] group-has-[[data-lobby]]/site:hidden md:hidden"
    >
      {tabs.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          className="flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-semibold text-muted aria-[current]:text-text"
        >
          <Icon aria-hidden className="size-5" /> {label}
        </Link>
      ))}
    </nav>
  );
}

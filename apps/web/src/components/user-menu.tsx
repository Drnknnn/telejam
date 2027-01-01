"use client";

import { Avatar } from "@flickmates/shared/react";
import { CircleHelp, HeartHandshake, Puzzle, Settings, Shield, ShieldCheck, User } from "lucide-react";
import Link from "next/link";
import { Dropdown } from "./dropdown";
import { ClerkSignOut, SignOut } from "./sign-out";

interface Props {
  /** Gehört zum Team von TeleJam */
  staff: boolean;
  clerk: boolean;
  user: { name: string; username: string | null; color: string; image: string | null };
}

export function UserMenu({ user, staff, clerk }: Props) {
  const item = "flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm hover:bg-line";
  return (
    <Dropdown label="Dein Menü" className="rounded-full" trigger={<Avatar {...user} size={38} />}>
      <Link href={`/u/${user.username}`} className={item}>
        <User className="size-4 text-muted" /> Mein Profil
      </Link>
      <Link href="/einstellungen" className={item}>
        <Settings className="size-4 text-muted" /> Einstellungen
      </Link>
      <Link href="/hilfe" className={item}>
        <CircleHelp className="size-4 text-muted" /> So geht’s
      </Link>
      <Link href="/plugin" className={item}>
        <Puzzle className="size-4 text-muted" /> Plugin
      </Link>
      <Link href="/mitmachen" className={item}>
        <HeartHandshake className="size-4 text-muted" /> Mitmachen
      </Link>
      <Link href="/moderation" className={item}>
        <Shield className="size-4 text-muted" /> Moderation
      </Link>
      {staff && (
        <Link href="/verwaltung" className={item}>
          <ShieldCheck className="size-4 text-muted" /> Verwaltung
        </Link>
      )}
      {clerk ? <ClerkSignOut className={item} /> : <SignOut className={item} />}
    </Dropdown>
  );
}

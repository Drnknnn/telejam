import { STAFF_LABELS } from "@flickmates/shared";
import type { Metadata } from "next";
import { StaffNav } from "@/components/staff/staff-nav";
import { isAdmin } from "@/lib/roles";
import { requireStaff } from "@/server/auth";

export const metadata: Metadata = { title: "Verwaltung" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-8">
      <h1 className="display text-5xl sm:text-6xl">Verwaltung</h1>
      <p className="mt-3 text-muted">Du bist {STAFF_LABELS[me.role!]} bei TeleJam.</p>
      <StaffNav admin={isAdmin(me)} />
      {children}
    </div>
  );
}

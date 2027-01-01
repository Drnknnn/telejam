import type { StaffRole } from "@flickmates/shared";

interface Who {
  id: string;
  role: StaffRole | null;
}

const RANK: Record<StaffRole, number> = { moderator: 1, admin: 2 };
const rank = (role: StaffRole | null | undefined) => (role ? RANK[role] : 0);

/** Gehört zum Team von TeleJam und darf überall moderieren */
export const isStaff = (who: { role: StaffRole | null } | null) => rank(who?.role) > 0;
/** Darf außerdem Rollen vergeben und das Dauerkino verwalten */
export const isAdmin = (who: { role: StaffRole | null } | null) => who?.role === "admin";

/** Moderatoren greifen nur bei normalen Konten ein, Admins auch bei Moderatoren. Sich selbst sperrt niemand. */
export const mayModerate = (by: Who, who: Who) => by.id !== who.id && rank(by.role) > rank(who.role);

/** Gilt die Sperre des Kontos noch? */
export const isBlocked = (who: { blockedAt: Date | null; blockedUntil: Date | null }, now = Date.now()) =>
  Boolean(who.blockedAt && (!who.blockedUntil || who.blockedUntil.getTime() > now));

/** Auswahl beim Sperren eines Kontos, in Tagen. 0 = dauerhaft */
export const BLOCK_LENGTHS = { 1: "1 Tag", 7: "7 Tage", 30: "30 Tage", 0: "Dauerhaft" } as const;

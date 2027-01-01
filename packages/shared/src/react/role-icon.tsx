import { Clapperboard, Crown, Mic, Shield, ShieldCheck } from "lucide-react";
import { STAFF_COLORS, STAFF_LABELS, type StaffRole } from "../protocol";

interface Props {
  host: boolean;
  mod: boolean;
  /** Team von TeleJam. Das Zeichen trägt immer die Farbe der Rolle. */
  staff?: StaffRole | null;
  /** Darf in diesem Jam mitreden */
  guest?: boolean;
  className?: string;
}

const STAFF_ICONS = { admin: Crown, moderator: ShieldCheck };

/** Kleine Zeichen vor dem Namen von Team, Host, Mods und Gästen */
export function RoleIcon({ host, mod, staff, guest = false, className = "size-3.5" }: Props) {
  const roles = [
    { on: staff, Icon: staff && STAFF_ICONS[staff], label: staff && `${STAFF_LABELS[staff]} bei TeleJam`, fill: staff === "admin" ? "fill-current" : "", color: staff && STAFF_COLORS[staff] },
    { on: host, Icon: Clapperboard, label: "Host", fill: "" },
    { on: mod && !host && !staff, Icon: Shield, label: "Mod", fill: "fill-current" },
    { on: guest, Icon: Mic, label: "Redet mit", fill: "" },
  ];
  return roles.map(
    ({ on, Icon, label, fill, color }) =>
      on &&
      Icon && (
        <span key={label} role="img" aria-label={label ?? ""} title={label ?? ""} className="mr-1 inline-block align-middle" style={{ color: color ?? undefined }}>
          <Icon aria-hidden className={`${className} -translate-y-px ${fill}`} />
        </span>
      ),
  );
}

/** Nur das Zeichen der Rolle, für Karten und Listen */
export const StaffIcon = ({ role, className }: { role: StaffRole | null | undefined; className?: string }) =>
  role ? <RoleIcon host={false} mod={false} staff={role} className={className} /> : null;

/** Rolle ausgeschrieben, für Profil und Infokarte */
export function StaffBadge({ role }: { role: StaffRole | null | undefined }) {
  if (!role) return null;
  const Icon = STAFF_ICONS[role];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-ink" style={{ background: STAFF_COLORS[role] }}>
      <Icon aria-hidden className="size-3.5" /> {STAFF_LABELS[role]}
    </span>
  );
}

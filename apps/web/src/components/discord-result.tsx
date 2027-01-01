"use client";

import { useSearchParams } from "next/navigation";

const TEXT: Record<string, string> = {
  abgebrochen: "Du hast die Verbindung zu Discord abgebrochen.",
  belegt: "Dieses Discord-Konto gehört schon zu einem anderen TeleJam-Konto. Trenne es zuerst dort.",
  fehler: "Discord ließ sich nicht verbinden. Versuch es noch einmal.",
};

/** Meldung nach der Rückkehr von Discord. Hat alles geklappt, zeigt das schon die Seite selbst. */
export function DiscordResult() {
  const text = TEXT[useSearchParams().get("discord") ?? ""];
  return text ? (
    <p role="alert" className="mt-2 text-sm text-[#ff9ca1]">
      {text}
    </p>
  ) : null;
}

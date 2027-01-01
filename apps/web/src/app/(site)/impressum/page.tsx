import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { LegalPage, OperatorAddress } from "@/components/legal";

export const metadata: Metadata = { title: "Impressum" };

export default async function Page() {
  await connection(); // Die Angaben kommen aus der Umgebung des Servers, nicht aus dem Build.
  return (
    <LegalPage title="Impressum">
      <h2>Angaben nach § 5 DDG</h2>
      <OperatorAddress />
      <h2>Kontaktstelle für Nutzer und Behörden</h2>
      <p>
        Unter der E-Mail-Adresse oben erreichst du uns direkt, auch als Kontaktstelle nach Artikel 11 und 12 des Gesetzes über
        digitale Dienste (DSA). Wir antworten auf Deutsch und Englisch.
      </p>
      <p>
        Rechtswidrige Inhalte kannst du am schnellsten <Link href="/melden">hier melden</Link>.
      </p>
      <h2>Streitbeilegung</h2>
      <p>Wir nehmen nicht an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teil und sind dazu auch nicht verpflichtet.</p>
      <h2>Marken</h2>
      <p>
        TeleJam gehört nicht zu Netflix, Amazon, YouTube, Discord oder anderen genannten Anbietern und wird von ihnen nicht unterstützt.
        Deren Namen und Logos gehören den jeweiligen Inhabern und zeigen nur, wo ein Film läuft.
      </p>
    </LegalPage>
  );
}

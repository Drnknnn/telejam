import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DemoControls } from "@/components/demo-controls";
import { currentUser } from "@/server/auth";
import { demoStats } from "@/server/demo";
import { demoEnabled } from "@/server/env";

export const metadata: Metadata = { title: "Testdaten" };

export default async function Page() {
  if (!demoEnabled()) notFound();
  const stats = await demoStats();
  const rows = [
    [stats.people, "erfundene Personen"],
    [stats.live, "laufende Jams"],
    [stats.sessions, "Jams insgesamt"],
    [stats.films, "Filme im Katalog"],
  ] as const;
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-8">
      <header>
        <h1 className="display text-5xl sm:text-6xl">Testdaten</h1>
        <p className="mt-4 text-lg text-text/90">
          Füllt TeleJam mit Hosts, Zuschauern, Filmen, laufenden und geplanten Jams. Demo-Hosts starten und pausieren
          Filme wirklich, so kannst du Lobby und Plugin auch allein ausprobieren.
        </p>
      </header>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-6 sm:grid-cols-4">
        {rows.map(([n, text]) => (
          <div key={text} className="flex flex-col-reverse">
            <dt className="text-sm text-muted">{text}</dt>
            <dd className="display text-5xl text-lilac">{n.toLocaleString("de-DE")}</dd>
          </div>
        ))}
      </dl>
      <DemoControls filled={stats.people > 0} loggedIn={Boolean(await currentUser())} />
      <p className="text-sm text-muted">
        Diese Seite gibt es nur in der Entwicklung. Echte Konten und deren Jams bleiben immer unberührt. Der Filmkatalog
        bleibt auch nach dem Entfernen erhalten.
      </p>
    </div>
  );
}

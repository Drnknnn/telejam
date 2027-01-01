import { Bug, Clapperboard, Code, Coffee, ExternalLink, Languages, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { kofiUrl, sourceUrl } from "@/server/env";

export const metadata: Metadata = {
  title: "Mitmachen",
  description: "TeleJam ist Open Source. Code, Ideen, Fehlerberichte und Übersetzungen sind willkommen.",
};
// Die Adressen kommen aus der Umgebung des Servers, nicht aus dem Build.
export const dynamic = "force-dynamic";

function Way({ icon: Icon, title, href, action, children }: { icon: LucideIcon; title: string; href: string; action: string; children: React.ReactNode }) {
  const external = href.startsWith("http");
  const Arrow = external ? ExternalLink : null;
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-5 py-7">
      <Icon aria-hidden className="mt-0.5 size-6 text-lilac" />
      <div>
        <h3 className="text-lg font-bold">{title}</h3>
        <p className="mt-1.5 max-w-xl leading-relaxed text-muted">{children}</p>
        <Link href={href} {...(external && { target: "_blank", rel: "noreferrer" })} className="mt-3 inline-flex items-center gap-1.5 font-semibold text-lilac hover:underline">
          {action} {Arrow && <Arrow aria-hidden className="size-4" />}
        </Link>
      </div>
    </li>
  );
}

export default function Page() {
  const source = sourceUrl();
  const kofi = kofiUrl();
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
      <h1 className="display mb-6 text-6xl">Mitmachen</h1>
      <p className="max-w-2xl text-lg text-text/90">
        TeleJam ist Open Source: Webseite, Plugin und Discord-Bot liegen offen auf GitHub. Du kannst nachsehen, was mit deinen Daten
        passiert, Fehler beheben, Neues bauen oder TeleJam selbst betreiben.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <a href={source} target="_blank" rel="noreferrer" className="btn btn-primary">
          <Code aria-hidden className="size-4" /> Code auf GitHub
        </a>
        {kofi && (
          <a href={kofi} target="_blank" rel="noreferrer" className="btn btn-quiet">
            <Coffee aria-hidden className="size-4" /> Auf Ko-fi unterstützen
          </a>
        )}
      </div>

      <h2 className="display mt-14 text-4xl">So kannst du helfen</h2>
      <ul className="mt-3 divide-y divide-line border-b border-line">
        <Way icon={Bug} title="Fehler melden, Ideen vorschlagen" href={`${source}/issues/new/choose`} action="Neuen Eintrag öffnen">
          Hakt ein Film, oder fehlt dir etwas? Schreib kurz auf, was du gemacht hast, was passiert ist und welchen Browser du nutzt.
        </Way>
        <Way icon={Code} title="Code beitragen" href={`${source}/blob/main/CONTRIBUTING.md`} action="Anleitung lesen">
          Das Projekt ist in TypeScript geschrieben und läuft nach drei Befehlen auf deinem Rechner, ohne Konto bei Clerk, Discord oder
          Netflix. Aufgaben für den Einstieg heißen „good first issue“.
        </Way>
        <Way icon={Languages} title="Übersetzen" href={`${source}/issues`} action="Auf GitHub absprechen">
          TeleJam gibt es bisher nur auf Deutsch. Für Englisch und weitere Sprachen suchen wir Leute, die mit anpacken.
        </Way>
        <Way icon={Clapperboard} title="Einen Jam hosten" href="/planen" action="Jam planen">
          TeleJam lebt von Leuten, die Filme zeigen. Such dir einen aus, setz eine Uhrzeit und lad deine Freunde ein.
        </Way>
      </ul>

      <h2 className="display mt-14 mb-4 text-4xl">Lizenz</h2>
      <p className="max-w-2xl leading-relaxed text-muted">
        Der Code steht unter der{" "}
        <a href={`${source}/blob/main/LICENSE`} target="_blank" rel="noreferrer" className="text-lilac underline">
          AGPL-3.0
        </a>
        . Du darfst ihn nutzen, verändern und weitergeben. Betreibst du eine veränderte Fassung für andere, gibst du auch deren Code
        offen weiter. Name und Logo von TeleJam gehören nicht dazu, eine eigene Fassung braucht einen eigenen Namen.
      </p>
      {kofi && (
        <p className="mt-4 max-w-2xl leading-relaxed text-muted">
          Was über Ko-fi kommt, fließt in Server und Domain. Alle Funktionen bleiben für alle kostenlos, eine Gegenleistung gibt es nicht.
        </p>
      )}
    </div>
  );
}

import { Check, ChevronDown, Minus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { dauerkinoEnabled, discordEnabled } from "@/server/env";

export const metadata: Metadata = {
  title: "So geht’s",
  description: "Wie ein Jam abläuft, wann du das Plugin brauchst und wofür Discord da ist.",
};
// Ob es Discord und Channels gibt, steht erst im Betrieb fest.
export const dynamic = "force-dynamic";

const link = "text-lilac underline";

interface Question {
  q: string;
  a: React.ReactNode;
}

export default function Page() {
  const discord = discordEnabled();
  const channels = dauerkinoEnabled();

  const steps = [
    ["Jam finden oder planen", "Sag bei einem Jam zu, oder such selbst einen Film aus und schick den Link an deine Leute."],
    ["In die Lobby kommen", `Sie öffnet 30 Minuten vor dem Start. Dort wartet ihr und chattet${discord ? ", und TeleJam führt dich in den Ton" : ""}.`],
    ["Zusammen schauen", "Nach dem Countdown läuft der Film bei allen zur selben Zeit. Pausiert der Host, pausieren alle."],
  ] as const;

  const voice = discord ? "für die Stimme des Hosts" : null;
  const needs = [
    { what: "Netflix und Prime Video", abo: "dein eigenes", plugin: "am Computer", discord: voice },
    { what: "YouTube", abo: null, plugin: null, discord: voice },
    ...(channels ? [{ what: "Channels", abo: null, plugin: null, discord: null }] : []),
  ];

  const groups: { id: string; title: string; questions: Question[] }[] = [
    {
      id: "start",
      title: "Zum Start",
      questions: [
        { q: "Was ist ein Jam?", a: "Ein Filmabend mit Host. Alle sehen denselben Film zur selben Zeit, jeder auf seinem eigenen Gerät. Daneben läuft der Chat." },
        {
          q: "Brauche ich ein eigenes Abo?",
          a: "Für Netflix und Prime Video ja, jeder schaut mit seinem eigenen Abo. TeleJam überträgt keine Filme, es hält nur eure Player auf derselben Stelle. Bei YouTube brauchst du keins.",
        },
        {
          q: "Was kostet TeleJam?",
          a: (
            <>
              Nichts. TeleJam ist Open Source, und alle Funktionen sind für alle kostenlos. Wie du helfen kannst, steht unter{" "}
              <Link href="/mitmachen" className={link}>
                Mitmachen
              </Link>
              .
            </>
          ),
        },
        {
          q: "Geht das auch am Handy?",
          a: `Zum Teil. Stöbern, planen und chatten geht überall, und YouTube läuft direkt auf TeleJam. Für Netflix und Prime Video brauchst du einen Computer, weil das Plugin nur dort läuft.`,
        },
        ...(channels
          ? [
              {
                q: "Was sind die Channels?",
                a: "Dort laufen rund um die Uhr kostenlose Filme von YouTube, ohne Host und für alle zur selben Zeit. Du kannst jederzeit dazukommen. Neue Filme beginnen zur vollen Stunde, dazwischen ist Pause.",
              },
            ]
          : []),
      ],
    },
    {
      id: "plugin",
      title: "Das Plugin",
      questions: [
        {
          q: "Wann brauche ich es?",
          a: (
            <>
              Nur für Jams über Netflix und Prime Video. Du installierst es einmal, danach arbeitet es von selbst.{" "}
              <Link href="/plugin" className={link}>
                Zum Plugin
              </Link>
            </>
          ),
        },
        { q: "Was macht es?", a: "Es öffnet den Film zum Start, hält deinen Player auf der Stelle des Hosts und zeigt den Chat neben dem Bild, auch im Vollbild." },
        { q: "In welchen Browsern läuft es?", a: "In Chrome, Edge, Brave, Opera und Firefox am Computer." },
        {
          q: "Sieht es mein Passwort oder was ich sonst schaue?",
          a: "Nein. Es läuft nur auf Netflix, Amazon mit Prime Video und TeleJam und liest deine Anmeldung dort nicht aus. Übertragen wird, wo dein Player im Jam gerade steht.",
        },
        { q: "Was passiert, wenn ich selbst pausiere?", a: "Nur dein Film hält an, die anderen schauen weiter. Mit „Aufholen“ springst du zurück zur Stelle des Hosts." },
      ],
    },
    ...(discord
      ? [
          {
            id: "discord",
            title: "Ton über Discord",
            questions: [
              { q: "Wofür ist Discord da?", a: "Darüber hörst du den Host. Der Film und sein Ton kommen weiter von deinem Streamingdienst." },
              {
                q: "Wie komme ich in den Ton?",
                a: "Die Lobby führt dich hin. Beim ersten Mal verbindest du dein Discord-Konto. Danach betrittst du einmal am Abend auf unserem Server den Sprachkanal „Foyer“, und wir bringen dich von Jam zu Jam.",
              },
              { q: "Muss ich Discord nutzen?", a: "Nein. Ohne Discord siehst du den Film und chattest mit, du hörst nur den Host nicht." },
              {
                q: "Kann mich jemand hören?",
                a: "Nein. Im Foyer sind alle stumm, und im Jam spricht nur der Host. Er kann bis zu vier Leute zum Mitreden einladen. Erst wenn du annimmst, hört man dich.",
              },
            ],
          },
        ]
      : []),
    {
      id: "hosten",
      title: "Selbst hosten",
      questions: [
        {
          q: "Wie plane ich einen Jam?",
          a: (
            <>
              Such unter{" "}
              <Link href="/planen" className={link}>
                Jam planen
              </Link>{" "}
              einen Film oder füge einen YouTube-Link ein. Dann wählst du eine Uhrzeit oder „Sofort“. Den Link zum Teilen bekommst du gleich danach.
            </>
          ),
        },
        { q: "Kann ich früher starten?", a: "Ja, sobald die Lobby offen ist. TeleJam fragt vorher nach, denn wer pünktlich kommt, verpasst dann den Anfang." },
        { q: "Kann ich nur mit Freunden schauen?", a: "Ja. Wähl beim Planen „Nur mit Link“, dann taucht der Jam nirgends auf und nur Leute mit dem Link finden ihn." },
        {
          q: "Was, wenn ich zu spät komme?",
          a: "30 Minuten nach der Startzeit verfällt der Jam. Bist du in der Lobby, kannst du dir Zeit lassen.",
        },
        {
          q: "Jemand stört im Chat. Was kann ich tun?",
          a: "Klick im Chat auf den Namen. Du kannst Nachrichten löschen, die Person sperren oder jemanden zum Mod machen. Gegen Spoiler lassen sich Nachrichten verzögert anzeigen.",
        },
      ],
    },
    {
      id: "probleme",
      title: "Wenn etwas hakt",
      questions: [
        { q: "Mein Film läuft nicht synchron.", a: "Kleine Abstände gleicht TeleJam selbst aus. Bist du weiter weg, klick auf „Aufholen“. Nach einer Werbepause kann es etwas dauern." },
        { q: "Der Film startet ohne Ton.", a: "Manche Browser verlangen vor dem ersten Ton einen Klick. Dann steht im Countdown ein Knopf dafür." },
        {
          q: "TeleJam erkennt mein Plugin nicht.",
          a: (
            <>
              Lade die Seite neu und prüfe, ob das Plugin im Browser eingeschaltet ist. Unter{" "}
              <Link href="/plugin" className={link}>
                Plugin
              </Link>{" "}
              steht, ob TeleJam es sieht.
            </>
          ),
        },
      ],
    },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
      <h1 className="display text-5xl sm:text-6xl">So geht’s</h1>
      <ol className="mt-8 grid gap-7 md:grid-cols-3">
        {steps.map(([title, text], i) => (
          <li key={title}>
            <span aria-hidden className="display text-5xl text-lilac">
              {i + 1}
            </span>
            <h2 className="mt-2 text-lg font-semibold">{title}</h2>
            <p className="mt-1 text-muted">{text}</p>
          </li>
        ))}
      </ol>

      <h2 className="display mt-14 mb-4 text-4xl">Was du brauchst</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-xl text-left">
          <thead className="text-sm text-muted">
            <tr className="border-b border-line">
              <th scope="col" className="py-3 pr-4 font-semibold">
                Ihr schaut über
              </th>
              <th scope="col" className="py-3 pr-4 font-semibold">
                Abo
              </th>
              <th scope="col" className="py-3 pr-4 font-semibold">
                Plugin
              </th>
              {discord && (
                <th scope="col" className="py-3 font-semibold">
                  Discord
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {needs.map((row) => (
              <tr key={row.what} className="border-b border-line">
                <th scope="row" className="py-4 pr-4 font-semibold">
                  {row.what}
                </th>
                <Need text={row.abo} />
                <Need text={row.plugin} />
                {discord && <Need text={row.discord} />}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted">Ein TeleJam-Konto brauchst du immer, sobald du in eine Lobby gehst.</p>

      {groups.map((group) => (
        <section key={group.id} id={group.id} className="scroll-mt-20">
          <h2 className="display mt-14 mb-3 text-4xl">{group.title}</h2>
          <div className="divide-y divide-line border-y border-line">
            {group.questions.map(({ q, a }) => (
              <details key={q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold hover:text-lilac [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
                </summary>
                <p className="max-w-2xl pb-5 leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>
      ))}

      <p className="mt-10 text-muted">
        Deine Frage ist nicht dabei? Schreib uns, die Adresse steht im{" "}
        <Link href="/impressum" className={link}>
          Impressum
        </Link>
        .
      </p>
    </div>
  );
}

function Need({ text }: { text: string | null }) {
  return (
    <td className="py-4 pr-4">
      {text ? (
        <span className="flex items-center gap-2">
          <Check aria-hidden className="size-4.5 shrink-0 text-lilac" strokeWidth={3} /> {text}
        </span>
      ) : (
        <span className="flex items-center gap-2 text-muted">
          <Minus aria-hidden className="size-4.5 shrink-0" /> nein
        </span>
      )}
    </td>
  );
}

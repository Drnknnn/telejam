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
    ["Jam finden oder planen", "Such dir einen Jam aus und klick auf „Ich bin dabei“. Oder plan selbst einen und schick deinen Freunden den Link."],
    ["In die Lobby gehen", `Sie öffnet 30 Minuten vor dem Start. Dort könnt ihr schon chatten.${discord ? " Den Host hörst du über Discord." : ""}`],
    ["Film schauen", "Der Film startet bei allen gleichzeitig. Drückt der Host auf Pause, hält er bei allen an."],
  ] as const;

  const voice = discord ? "optional" : null;
  const needs = [
    { what: "Kostenpflichtiger Streamingdienst", abo: "ja", plugin: "ja", discord: voice },
    { what: "YouTube", abo: null, plugin: null, discord: voice },
    { what: "YouTube mit Altersbeschränkung", abo: null, plugin: "ja", discord: voice },
    ...(channels ? [{ what: "TeleJam-Channels", abo: null, plugin: null, discord: null }] : []),
  ];

  const groups: { id: string; title: string; questions: Question[] }[] = [
    {
      id: "start",
      title: "Allgemein",
      questions: [
        { q: "Was ist ein Jam?", a: "Ein Filmabend übers Internet. Alle sehen denselben Film zur selben Zeit, jeder auf seinem eigenen Gerät. Ein Host steuert den Film, und nebenbei könnt ihr chatten." },
        { q: "Welche Streamingdienste gehen?", a: "Netflix, Prime Video und YouTube." },
        {
          q: "Brauche ich ein eigenes Abo?",
          a: "Bei kostenpflichtigen Streamingdiensten ja, und zwar jeder von euch. TeleJam überträgt keine Filme, sondern sorgt nur dafür, dass sie bei allen gleichzeitig laufen. Für YouTube brauchst du kein Abo.",
        },
        {
          q: "Was kostet TeleJam?",
          a: (
            <>
              Nichts, alle Funktionen sind kostenlos. TeleJam ist Open Source. Wie du helfen kannst, steht unter{" "}
              <Link href="/mitmachen" className={link}>
                Mitmachen
              </Link>
              .
            </>
          ),
        },
        {
          q: "Geht das auch am Handy?",
          a: "Jams über YouTube kannst du am Handy schauen. Für kostenpflichtige Streamingdienste und YouTube-Videos mit Altersbeschränkung brauchst du einen Computer, weil das Plugin am Handy nicht läuft. Jams planen und chatten geht überall.",
        },
        ...(channels
          ? [
              {
                q: "Was sind die Channels?",
                a: "Dort laufen rund um die Uhr kostenlose Filme von YouTube, ohne Host. Du kannst jederzeit einsteigen. Jeder Film beginnt zur vollen Stunde, dazwischen ist Pause.",
              },
            ]
          : []),
      ],
    },
    {
      id: "plugin",
      title: "Plugin",
      questions: [
        {
          q: "Wann brauche ich es?",
          a: (
            <>
              Für kostenpflichtige Streamingdienste und für YouTube-Videos mit Altersbeschränkung. Du installierst es einmal, danach läuft es automatisch.{" "}
              <Link href="/plugin" className={link}>
                Zum Plugin
              </Link>
            </>
          ),
        },
        { q: "Was macht es?", a: "Es öffnet den Film zum Start, hält ihn bei allen synchron und zeigt den Chat neben dem Bild, auch im Vollbild." },
        { q: "In welchen Browsern läuft es?", a: "In Chrome, Edge, Brave, Opera und Firefox am Computer." },
        {
          q: "Sieht es mein Passwort oder was ich sonst schaue?",
          a: "Nein. Es läuft nur auf Netflix, Amazon (wegen Prime Video), YouTube und TeleJam. Auf YouTube greift es nur beim Film eures Jams ein. Es liest dort keine Zugangsdaten aus. Übertragen wird nur, was im Jam passiert, zum Beispiel ob dein Film gerade läuft.",
        },
        { q: "Was passiert, wenn ich selbst pausiere?", a: "Dann hält nur dein Film an, bei den anderen läuft er weiter. Mit „Aufholen“ springst du wieder zur Stelle des Hosts." },
      ],
    },
    ...(discord
      ? [
          {
            id: "discord",
            title: "Discord",
            questions: [
              { q: "Wofür brauche ich Discord?", a: "Um den Host zu hören. Er spricht während des Films in einem Sprachkanal auf unserem Discord-Server. Der Ton des Films kommt wie gewohnt vom Streamingdienst." },
              {
                q: "Wie höre ich den Host?",
                a: "Verbinde in der Lobby einmalig dein Discord-Konto. Geh dann auf unserem Discord-Server in den Sprachkanal „Foyer“. Von dort verschiebt dich unser Bot automatisch in den Sprachkanal des Jams.",
              },
              { q: "Geht es auch ohne Discord?", a: "Ja. Film und Chat funktionieren genauso, du hörst nur den Host nicht." },
              {
                q: "Kann mich jemand hören?",
                a: "Nein, als Zuschauer bist du dort stumm. Der Host kann aber bis zu vier Leute zum Mitreden einladen. Erst wenn du annimmst, können dich die anderen hören.",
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
              einen Film aus oder füge einen YouTube-Link ein. Wähl dann eine Uhrzeit oder „Sofort“. Danach bekommst du einen Link, den du verschicken kannst.
            </>
          ),
        },
        { q: "Kann ich früher starten?", a: "Ja, sobald die Lobby offen ist. Wer erst zur geplanten Zeit kommt, verpasst dann aber den Anfang. Deshalb fragt TeleJam vorher noch einmal nach." },
        { q: "Kann ich nur mit Freunden schauen?", a: "Ja. Wähl beim Planen „Nur mit Link“. Der Jam wird dann nirgends angezeigt, und nur wer den Link hat, kann mitschauen." },
        { q: "Was passiert, wenn ich zu spät komme?", a: "Bist du 30 Minuten nach der geplanten Zeit noch nicht in der Lobby, wird der Jam automatisch beendet." },
        {
          q: "Was kann ich tun, wenn jemand im Chat stört?",
          a: "Klick im Chat auf den Namen. Dort kannst du die Person sperren oder ihre Nachrichten löschen. Du kannst auch jemanden zum Mod machen, der dir dabei hilft.",
        },
      ],
    },
    {
      id: "probleme",
      title: "Probleme lösen",
      questions: [
        { q: "Mein Film läuft nicht synchron.", a: "Kleine Abweichungen gleicht TeleJam automatisch aus. Bei größeren klick auf „Aufholen“." },
        {
          q: "Mein YouTube-Video läuft nicht in der Lobby.",
          a: "Manche Videos darf man nur direkt auf YouTube ansehen, meist wegen einer Altersbeschränkung. Der Host bekommt dann beim Planen einen Hinweis. Zum Start öffnet das Plugin YouTube, mit dem Chat daneben. Bei einer Altersbeschränkung musst du auf YouTube angemeldet sein und dein Alter bestätigt haben.",
        },
        { q: "Der Film startet ohne Ton.", a: "Manche Browser spielen Ton erst ab, wenn du einmal auf die Seite geklickt hast. Klick dann im Countdown auf „Ton freigeben“." },
        {
          q: "TeleJam erkennt mein Plugin nicht.",
          a: (
            <>
              Prüf, ob das Plugin in deinem Browser eingeschaltet ist, und lade die Seite neu. Auf der{" "}
              <Link href="/plugin" className={link}>
                Plugin-Seite
              </Link>{" "}
              siehst du, ob es erkannt wird.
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
                Film läuft über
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
      <p className="mt-3 text-sm text-muted">{discord && "Über Discord hörst du den Host. "}Für die Lobby brauchst du immer ein kostenloses TeleJam-Konto.</p>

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

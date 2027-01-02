import { Download } from "lucide-react";
import type { Metadata } from "next";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { PluginStatus } from "@/components/plugin-status";
import { storeUrls } from "@/server/env";

export const metadata: Metadata = { title: "Plugin" };
// Was es zum Laden gibt, steht erst im Betrieb fest, nicht schon beim Bauen.
export const dynamic = "force-dynamic";

const code = "rounded bg-ink px-1.5 py-0.5 text-sm text-lilac";
/** Legt das Dockerfile dort ab, passend zur Adresse dieser Webseite. */
const packed = (browser: string) => existsSync(join(process.cwd(), "public/plugin", `telejam-${browser}.zip`));

function Get({ store, file, children }: { store: string | null; file: string | null; children: string }) {
  if (store)
    return (
      <a href={store} target="_blank" rel="noreferrer" className="btn btn-primary">
        Zu {children} hinzufügen
      </a>
    );
  return (
    file && (
      <a href={file} download className="btn btn-primary">
        <Download aria-hidden className="size-4" /> Testversion für {children}
      </a>
    )
  );
}

export default function Page() {
  const { chrome, firefox } = storeUrls();
  const [chromeFile, firefoxFile] = ["chrome", "firefox"].map((b) => (packed(b) ? `/plugin/telejam-${b}.zip` : null)) as [string | null, string | null];
  const list = "list-decimal space-y-3 pl-6 leading-relaxed marker:font-bold marker:text-lilac";
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
      <h1 className="display mb-6 text-6xl">Das Plugin</h1>
      <p className="mb-8 max-w-2xl text-lg text-text/90">
        Es öffnet den Film zum Start, hält ihn bei allen synchron und zeigt den Chat neben dem Bild. Für Chrome, Edge, Brave, Opera und Firefox am Computer. Jams über YouTube laufen auch ohne Plugin direkt auf TeleJam.
      </p>
      <PluginStatus />
      <div className="flex flex-wrap gap-3">
        <Get store={chrome} file={chromeFile}>
          Chrome, Edge und Brave
        </Get>
        <Get store={firefox} file={firefoxFile}>
          Firefox
        </Get>
      </div>

      {!chrome && (
        <section>
          <h2 className="display mt-12 mb-4 text-4xl">Testversion in Chrome, Edge und Brave</h2>
          <ol className={list}>
            {chromeFile ? (
              <li>Die Datei laden und entpacken. Den Ordner danach behalten, der Browser startet das Plugin von dort.</li>
            ) : (
              <li>
                Im Projektordner <code className={code}>npm run build:extension</code> ausführen.
              </li>
            )}
            <li>
              <code className={code}>chrome://extensions</code> öffnen und oben rechts den Entwicklermodus einschalten.
            </li>
            <li>
              „Entpackte Erweiterung laden“ wählen und {chromeFile ? "den entpackten Ordner" : <code className={code}>apps/extension/.output/chrome-mv3</code>}{" "}
              auswählen.
            </li>
            <li>Oben auf dieser Seite erscheint dann, dass das Plugin aktiv ist.</li>
          </ol>
        </section>
      )}
      {!firefox && (
        <section>
          <h2 className="display mt-12 mb-4 text-4xl">Testversion in Firefox</h2>
          <ol className={list}>
            {firefoxFile ? (
              <li>Die Datei laden. Entpacken ist nicht nötig.</li>
            ) : (
              <li>
                Im Projektordner <code className={code}>npm run build:extension:firefox</code> ausführen.
              </li>
            )}
            <li>
              <code className={code}>about:debugging#/runtime/this-firefox</code> öffnen und „Temporäres Add-on laden“ wählen.
            </li>
            <li>
              {firefoxFile ? "Die geladene Datei" : <code className={code}>apps/extension/.output/firefox-mv2/manifest.json</code>} auswählen.
            </li>
          </ol>
          <p className="mt-4 text-muted">Firefox vergisst die Testversion beim Beenden. Aus dem Add-on-Store bleibt sie später dauerhaft.</p>
        </section>
      )}

      <h2 className="display mt-12 mb-4 text-4xl">Was es darf</h2>
      <p className="max-w-2xl leading-relaxed text-muted">
        Das Plugin läuft nur auf Netflix, Amazon mit Prime Video, YouTube und TeleJam. Auf YouTube greift es nur beim Film eures Jams ein. Deine Anmeldung dort liest es nicht aus.
        Übertragen werden dein Player-Status, Chat und Reaktionen. Als Host zusätzlich die Stelle im Film und, falls er
        noch fehlt, der Link zum Film.
      </p>
    </div>
  );
}

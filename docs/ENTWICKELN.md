# Entwickeln

Wie du TeleJam startest, steht in der [README](../README.md#ausprobieren).

## Aufbau

| Ordner | Inhalt |
|---|---|
| `apps/web` | Webseite, Datenbank, Live-Server und Discord-Bot, alles in einem Node-Prozess |
| `apps/extension` | Plugin für Chrome, Edge, Brave, Opera und Firefox |
| `packages/shared` | Synchronisation, Nachrichten und Oberfläche, die Webseite und Plugin gemeinsam nutzen |
| `tests`, `scripts` | Tests und Testabende im Browser |

Namen wie `@flickmates/web` stammen noch vom alten Projektnamen.

Wo was passiert:

| Thema | Code |
|---|---|
| Lobby, Chat, Rechte | `apps/web/src/server/rooms.ts` |
| Mods und Sperren | `apps/web/src/server/moderation.ts` |
| Channels | `apps/web/src/server/dauerkino*.ts`, Pausenbilder in `apps/web/src/lib/breaks.ts` |
| Discord-Bot | `apps/web/src/server/discord/` |
| Anmeldung | `apps/web/src/server/auth.ts`, mit Clerk `clerk.ts` daneben |

## Lokale Umgebung

- Die Datenbank liegt in `apps/web/.data`. Zum Zurücksetzen den Ordner löschen.
- Ohne Schlüssel von TMDB gibt es nur die mitgelieferten Beispielfilme. Ein Schlüssel ist kostenlos.
- Der Demo-Player braucht kein Abo. Es gibt ihn nur lokal.
- http://localhost:3000/testdaten legt erfundene Hosts, Zuschauer und Jams an und löscht sie wieder. Deine eigenen Konten bleiben dabei unberührt.

## Plugin laden

```sh
npm run build:extension           # Chrome, Edge, Brave, Opera
npm run build:extension:firefox   # Firefox
```

- **Chrome, Edge, Brave, Opera:** `chrome://extensions` öffnen, den Entwicklermodus einschalten, „Entpackte Erweiterung laden“ klicken und `apps/extension/.output/chrome-mv3` wählen.
- **Firefox:** `about:debugging#/runtime/this-firefox` öffnen, „Temporäres Add-on laden“ klicken und `apps/extension/.output/firefox-mv2/manifest.json` wählen. Firefox vergisst es beim Beenden.

Zum Testen zu zweit öffnest du zwei Chrome-Profile und lädst das Plugin in beiden.

Das Plugin gilt immer nur für eine Adresse, hier `localhost:3000`. Für eine andere setzt du beim Bauen `WXT_APP_URL`. Lade in einem Profil nie zwei TeleJam-Plugins gleichzeitig, sonst steuern beide denselben Film.

## Tests

```sh
npm test
npm run typecheck
```

Die Testabende spielen ganze Filmabende mit mehreren Browsern durch. Netflix, Prime Video, YouTube und Discord sind dabei nachgebaut. Port 3000 muss frei sein.

```sh
npx playwright-core install chromium    # einmalig
npm run build
npm run test:e2e                        # alle
npm run test:e2e -- netflix             # nur einer
```

Für Firefox: `npm run build:extension:firefox`, dann `npm run test:firefox`. Firefox muss installiert sein.

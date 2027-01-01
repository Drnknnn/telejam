# TeleJam

**Einer drückt Play, alle jammen mit.** TeleJam ist Twitch für Filmabende: Ein Host zeigt einen Film, und alle schauen zur selben Zeit mit, jeder auf seinem eigenen Bildschirm. → [telejam.tv](https://telejam.tv)

- **Synchron:** Startet, pausiert oder spult der Host, folgen alle.
- **Ohne Übertragung:** Bei Netflix und Prime Video schaut jeder mit dem eigenen Abo. Das Plugin steuert nur den Player.
- **YouTube und Dauerkino** laufen ohne Plugin direkt auf der Seite, das Dauerkino rund um die Uhr.
- **Gemeinsam:** Chat neben dem Film, die Stimme des Hosts über Discord, bis zu vier Gäste zum Mitreden.

*TeleJam is an open-source watch party platform: a website, a browser extension (Chrome, Edge, Brave, Firefox) and a Discord bot that keep everyone at the same spot in a film. The UI is German for now, help with translations is welcome. Issues and pull requests in English are fine, see [CONTRIBUTING.md](CONTRIBUTING.md).*

| Ordner | Inhalt |
|---|---|
| `apps/web` | Webseite, Datenbank, Live-Server und Discord-Bot |
| `apps/extension` | Plugin für Chrome, Edge, Brave, Opera und Firefox |
| `packages/shared` | Sync-Logik, Protokoll und gemeinsame Oberfläche |
| `docs` | [Gesamtplan](docs/PLAN.md), [Ton über Discord](docs/DISCORD.md), [Betrieb auf einem gemeinsamen VPS](docs/BETRIEB.md) |
| `store` | Texte und Bilder für die Plugin-Stores |

Mitmachen: [CONTRIBUTING.md](CONTRIBUTING.md). Technische Namen wie `@flickmates/*` und die Datenbank stammen noch vom alten Projektnamen.

## Starten

Voraussetzung ist Node.js 22 oder neuer.

```sh
npm install
cp apps/web/.env.example apps/web/.env.local   # AUTH_SECRET setzen, TMDB_API_KEY für Suche und Poster
npm run dev                                     # http://localhost:3000
npm run build:extension                         # für Firefox: npm run build:extension:firefox
```

Plugin laden:

- **Chrome, Edge, Brave:** `chrome://extensions` öffnen, Entwicklermodus einschalten, „Entpackte Erweiterung laden“ und `apps/extension/.output/chrome-mv3` wählen.
- **Firefox:** `about:debugging#/runtime/this-firefox` öffnen, „Temporäres Add-on laden“ und `apps/extension/.output/firefox-mv2/manifest.json` wählen. Firefox vergisst es beim Beenden.

Ohne `DATABASE_URL` liegt eine lokale Datenbank in `apps/web/.data`. Der Demo-Player ist nur lokal wählbar und braucht kein Abo.

### Moderation

Mods und Sperren gelten für den Kanal eines Hosts, also für alle seine Sessions. Der Host ernennt Mods unter `/moderation` oder im Chat mit einem Klick auf den Namen. Mods löschen Nachrichten, sperren Zuschauer im Chat und stellen Anti-Spoiler, langsamen Modus oder „Nur Follower“ ein, aber nicht gegen den Host oder andere Mods. Gesperrte können weiter mitschauen. Anti-Spoiler hält Nachrichten 30 Sekunden bis 3 Minuten zurück, nur Host, Mods und Verfasser sehen sie sofort. Die Rechte prüft `apps/web/src/server/rooms.ts`, gespeichert wird in `moderation.ts` daneben. Zum Ausprobieren macht dich http://localhost:3000/testdaten zum Mod aller Demo-Hosts.

### Dauerkino

Mit `DAUERKINO=1` laufen in vier Räumen rund um die Uhr kostenlose Filme von YouTube, ohne Host, ohne Discord und ohne Plugin. Mit Docker ist es eingeschaltet, `DAUERKINO=0` schaltet es ab. Admins verwalten Räume, Programm und Pausenbilder unter `/verwaltung/dauerkino`. `apps/web/src/server/dauerkino-films.ts` enthält nur das Anfangsprogramm für eine leere Datenbank. Jeder Film beginnt zur vollen Stunde, dazwischen laufen Pausenbilder (`apps/web/src/lib/breaks.ts`). Filme lassen sich einzeln oder als ganze Playlist einfügen; eine Playlist liest der YouTube-Player im Browser des Admins aus, ohne Schlüssel und höchstens 200 Videos. Ins Programm gehören nur ganze Filme von offiziellen Kanälen mit Lizenz, höchstens FSK 12. Verschwundene Videos werden übersprungen. Nachrichten werden nach etwa einem Tag gelöscht.

### Team

| Rolle | Darf |
|---|---|
| Moderator | in allen Chats löschen und sperren, Jams beenden, Konten sperren, Meldungen bearbeiten |
| Admin | dazu Rollen vergeben und das Dauerkino verwalten |

Niemand kommt gegen Gleich- oder Höherrangige an. Die ersten Admins stehen in `ADMIN_USERS`, alles Weitere liegt unter `/verwaltung`, samt Verlauf.

### Testdaten

http://localhost:3000/testdaten füllt die lokale Datenbank mit erfundenen Hosts, Zuschauern, Filmen, laufenden und geplanten Sessions und leert sie wieder. Solange Testdaten da sind, belebt der Server die Räume: Demo-Hosts starten, pausieren und planen neu, Zuschauer kommen, gehen und chatten. Erfundene Personen haben Kennungen mit `demo-`, echte Konten bleiben unberührt. In Produktion gibt es die Seite nicht. Code: `apps/web/src/server/demo*.ts`.

Zu zweit auf einem Rechner testen: zwei Chrome-Profile öffnen und das Plugin in beiden laden.

## Mit Docker

Voraussetzung ist Docker mit Compose 2.24 oder neuer. Node.js wird auf dem Rechner nicht gebraucht.

```sh
cp .env.example .env                     # AUTH_SECRET und POSTGRES_PASSWORD setzen
docker compose up -d --build             # http://localhost:3000
docker compose run --rm --build plugin   # Plugin nach apps/extension/.output/chrome-mv3
```

| Container | Aufgabe |
|---|---|
| `web` | Webseite, API und Live-Server. Nur einmal starten, die Räume liegen in seinem Arbeitsspeicher |
| `db` | Postgres, Daten im Volume `db-data` |
| `proxy` | Nur auf dem Server: Caddy mit HTTPS |
| `plugin` | Läuft nur auf Zuruf und baut das Plugin |

Lokal sind Demo-Player und Testdaten an. `docker compose down` behält die Datenbank, `docker compose down -v` löscht sie. Ob der Server samt Datenbank läuft, zeigt `/api/health`.

### Auf dem Server

Die Domain muss auf den Server zeigen, die Ports 80 und 443 müssen offen sein. In `.env` zusätzlich `COMPOSE_FILE` und `DOMAIN` einschalten. Danach gelten dieselben Befehle wie oben, auch zum Aktualisieren nach `git pull`. Das Plugin bekommt dabei automatisch die Adresse der Domain.

Vor dem ersten Start auf dem Server müssen in `.env` auch die Angaben für Impressum und Datenschutzerklärung stehen (`OPERATOR_…`), sonst startet er nicht. `ADMIN_USERS` legt die ersten Admins fest. Die Rechtstexte beschreiben unseren Betrieb mit Cloudflare und täglicher Sicherung. Passe sie an deinen an und lass sie prüfen. Name und Logo von TeleJam darfst du für eine eigene Seite nicht verwenden.

Das Image baut die Plugins für deine Adresse gleich mit, unter `/plugin` kann man sie laden.

### Anmeldung über Clerk

Ohne Schlüssel läuft der eingebaute Login (Better Auth), so auch beim Entwickeln und in den Browser-Tests. Stehen beide Schlüssel von Clerk in der Umgebung, übernimmt Clerk Registrierung und Anmeldung, und der eingebaute Login ist zu. Ein Build ist dafür nicht nötig. Unser Profil entsteht beim ersten Besuch, die E-Mail-Adresse bleibt bei Clerk. Konten ziehen beim Wechsel nicht mit um, auch nicht zwischen Test- und Echtbetrieb von Clerk. Code: `apps/web/src/server/clerk.ts` und `src/proxy.ts`.

## Prüfen

```sh
npm test
npm run typecheck
npm run test:e2e -- --dev           # gegen den Entwicklungsserver
npm run build && npm run test:e2e   # ein Ablauf allein: npm run test:e2e -- netflix
npm run build:extension:firefox && npm run test:firefox   # installiertes Firefox, mit „-- netflix“ die Attrappe
```

Der Browser-Test nutzt für Netflix und Prime nachgebaute Seiten, nicht die echten Dienste. Port 3000 muss dafür frei sein. Einmalig vorher: `npx playwright-core install chromium`.

## Plugin für eine andere Adresse

Die Adresse der Webseite wird fest ins Plugin eingebaut: beim Bauen `WXT_APP_URL=https://…` setzen und auf dem Server `APP_URL` auf dieselbe Adresse. Für telejam.tv macht das `npm run build:extension:live`, für die Stores `npm run build:stores` (siehe [store/README.md](store/README.md)). Lade in einem Browser-Profil immer nur ein TeleJam-Plugin, sonst steuern zwei denselben Film.

## Lizenz

[AGPL-3.0](LICENSE). Wer eine veränderte Fassung für andere betreibt, stellt auch deren Quelltext bereit (`SOURCE_URL`). Name, Logo und die Bilder in `marke/` gehören nicht zur Lizenz.

Netflix, Prime Video, YouTube, Discord und TMDB sind Marken ihrer Inhaber. TeleJam gehört nicht zu ihnen und wird von ihnen nicht unterstützt. Filmdaten: [TMDB](https://www.themoviedb.org), Verfügbarkeit: JustWatch, Film-Links: [Wikidata](https://www.wikidata.org).

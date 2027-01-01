# Mitmachen bei TeleJam

Schön, dass du helfen willst. Fehlerberichte, Ideen, Code und Übersetzungen sind willkommen. English is fine too, in issues and pull requests.

## Fehler und Ideen

Öffne ein [Issue](https://github.com/Drnknnn/telejam/issues/new/choose). Bei Fehlern helfen drei Angaben: was du gemacht hast, was passiert ist und welcher Browser mit welchem Dienst lief. Sicherheitslücken bitte nicht öffentlich, siehe [SECURITY.md](SECURITY.md).

## Code

Du brauchst Node.js 22 oder neuer, sonst nichts. Ohne Schlüssel laufen der eingebaute Login, eine Datenbank im Ordner `.data` und ein Demo-Player.

```sh
git clone https://github.com/Drnknnn/telejam.git
cd telejam
npm install
cp apps/web/.env.example apps/web/.env.local
echo "AUTH_SECRET=$(openssl rand -base64 32)" >> apps/web/.env.local
npm run dev
```

Unter http://localhost:3000/testdaten füllst du die Seite mit erfundenen Hosts und Jams. Wie du das Plugin baust und zu zweit testest, steht in der [README](README.md).

1. Sprich größere Änderungen vorher in einem Issue ab. Kleine Korrekturen kannst du direkt schicken.
2. Arbeite in einem eigenen Branch und halte einen Pull Request bei einem Thema.
3. Lass vorher `npm test` und `npm run typecheck` laufen. Änderst du Synchronisation, Lobby oder Plugin, auch den passenden Testabend: `npm run build && npm run test:e2e -- demo`.
4. Beschreibe im Pull Request, was sich für Nutzer ändert. Bei sichtbaren Änderungen hilft ein Bild.

### Gut zu wissen

- Texte in der Oberfläche und Kommentare sind deutsch. Ein Kommentar erklärt das Warum, nicht das Was.
- Das Plugin aus dem Store hinkt der Webseite hinterher. Änderungen an `packages/shared/src/protocol.ts` müssen mit der vorigen Plugin-Version weiterlaufen.
- Neue Berechtigungen im Plugin brauchen einen guten Grund, denn alle Nutzer müssen ihnen neu zustimmen.
- Schlüssel gehören nie ins Repo, auch nicht in Tests oder Bildschirmfotos.

## Was wir nicht aufnehmen

- Alles, was Filme kopiert, überträgt oder Kopierschutz und Werbung umgeht. TeleJam steuert nur den Player, den jeder mit eigenem Abo offen hat.
- Sammeln von Nutzerdaten, Werbung und Analyse-Dienste.

## Lizenz

Mit deinem Beitrag stellst du ihn unter die [AGPL-3.0](LICENSE), wie den Rest des Projekts. Du behältst dein Urheberrecht. Name und Logo von TeleJam sind davon ausgenommen, siehe [marke/README.md](marke/README.md).

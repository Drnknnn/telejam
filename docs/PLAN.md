# TeleJam – Gesamtplan

**Twitch für Filmabende.** Ein Host startet einen Film, alle schauen synchron mit ihrem eigenen Netflix- oder Prime-Abo. Der Film wird nie übertragen, nur Steuersignale, Chat und Stimme/Webcam des Hosts.

## Bausteine

| Teil | Ordner | Aufgabe |
|---|---|---|
| Webseite + Server | `apps/web` | Entdecken, Profile, Sessions planen, Lobby, Host-Studio, API, WebSocket |
| Browser-Plugin | `apps/extension` | Film-Tab öffnen, Countdown, Player steuern, Sidebar mit Chat |
| Gemeinsamer Kern | `packages/shared` | Nachrichtenprotokoll, Sync-Berechnung, Film-Links |

Webseite und WebSocket laufen in **einem** Node-Prozess. Lokal steckt die Datenbank in einem Ordner (PGlite), produktiv reicht `DATABASE_URL` für ein echtes Postgres.

## Ablauf eines Filmabends

1. Host plant eine Session: Film, Dienst, Startzeit. Der Film-Link wird automatisch gesucht.
2. 30 Minuten vorher öffnet die Lobby. Alle sehen, wer da ist und wer das Plugin hat.
3. Host schaltet Mikro und optional Webcam ein.
4. Host drückt **Film starten**. Alle bekommen einen Countdown, das Plugin öffnet den Film-Tab und lädt vor. Wer erst danach dazukommt, landet in der Lobby und öffnet den Film dort selbst.
5. Bei 0 läuft der Film überall los. Ab dann führt der Player des Hosts: Pause, Weiter und Spulen gelten für alle.
6. Host beendet die Session.

## Synchronisation

- Der Server hält den Zustand `{ playing, position, at }`. Liegt `at` in der Zukunft, ist das der Countdown.
- Jeder Client misst den Versatz seiner Uhr zum Server und berechnet daraus die Soll-Position.
- Kleine Abweichung: Tempo minimal anpassen. Große Abweichung: springen.
- Pausiert ein Zuschauer selbst, bleibt er entkoppelt, bis er auf „Wieder synchronisieren" klickt.
- Netflix verträgt kein direktes Setzen von `video.currentTime`. Gesprungen wird über die Player-Schnittstelle der Netflix-Seite.

## Film-Links (das alte Netflix-ID-Problem)

1. **Eigene Datenbank:** einmal gefunden, für immer bekannt.
2. **Wikidata:** Eigenschaft P1874 (Netflix) und P8055 (Prime), gesucht über die TMDB-ID. Kostenlos, ohne Schlüssel.
3. **Host:** fügt den Link ein, oder das Plugin liest ihn aus dem geöffneten Film.

Möglicher Ausbau: ein bezahlter Dienst mit Deeplinks je Land (Watchmode, Streaming Availability).

## Stimme und Webcam

Stufe 1 überträgt direkt vom Host zu jedem Zuschauer (WebRTC). Das kostet nichts, begrenzt aber die Zuschauerzahl über den Upload des Hosts, und Host und Zuschauer können gegenseitig ihre IP-Adresse sehen.

Stufe 2 für öffentliche, größere Runden: ein Medienserver wie LiveKit. Der Medien-Teil ist dafür in eigenen Dateien gekapselt.

In der Beta läuft der Ton stattdessen über Räume auf einem eigenen Discord-Server, siehe [DISCORD.md](DISCORD.md). Eigene Server für Ton und Bild sind die Ausbaustufe danach.

## Stand und nächste Schritte

Live-Umgebung, Staging und die Schritte zum Start stehen in [BETRIEB.md](BETRIEB.md). Offen:

- Sicherung der Datenbank an einem zweiten Ort
- Bereich „Gratis-Filme“ neben dem Dauerkino
- Englische Oberfläche
- Eigene Server für Stimme und Webcam (LiveKit) statt Discord
- TMDB verlangt für kommerzielle Nutzung eine eigene Vereinbarung
- Nutzungsbedingungen von Netflix und Prime Video zur Player-Steuerung anwaltlich prüfen lassen

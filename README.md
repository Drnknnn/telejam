<picture>
  <source media="(prefers-color-scheme: dark)" srcset="marke/logo/wort-dunkel.svg">
  <img src="marke/logo/wort-hell.svg" alt="TeleJam" width="260">
</picture>

**Einer drückt Play, alle jammen mit.**

TeleJam ist Twitch für Filmabende. Ein Host startet einen Film, und bei allen anderen läuft er auf derselben Stelle mit, jeder auf seinem eigenen Bildschirm.

![Links läuft ein Film, rechts daneben der Chat der Runde](docs/bilder/film-mit-chat.webp)

- **Alle auf derselben Stelle.** Der Host pausiert oder spult, und alle folgen.
- **Chat und Reaktionen** direkt neben dem Film, auch im Vollbild.
- **Der Host ist zu hören.** Seine Stimme läuft über Discord, bis zu vier Gäste können mitreden.
- **Netflix und Prime Video** mit dem eigenen Abo. TeleJam steuert nur den Player und überträgt keine Filme.
- **Dauerkino:** Räume, in denen rund um die Uhr kostenlose YouTube-Filme laufen.

[telejam.tv](https://telejam.tv) ist noch in der geschlossenen Beta.

> **English:** TeleJam is an open-source watch party platform: a website, a browser extension for Chrome, Edge, Brave and Firefox, and a Discord bot. The interface is German for now, and help with translations is very welcome. Issues and pull requests in English are fine.

## Ausprobieren

Du brauchst nur [Node.js](https://nodejs.org) ab Version 22.

```sh
git clone https://github.com/Drnknnn/telejam.git
cd telejam
npm install
cp apps/web/.env.example apps/web/.env.local
```

Trag in `apps/web/.env.local` bei `AUTH_SECRET` eine lange, zufällige Zeichenfolge ein. Danach:

```sh
npm run dev
```

TeleJam läuft jetzt auf http://localhost:3000. Unter http://localhost:3000/testdaten füllst du es mit erfundenen Hosts und Jams.

## Mehr dazu

- [Mitmachen](CONTRIBUTING.md): Fehler melden, Ideen vorschlagen, Code beitragen
- [Entwickeln](docs/ENTWICKELN.md): Aufbau, Plugin laden, Tests
- [Selbst betreiben](docs/SELBST-BETREIBEN.md): mit Docker auf dem eigenen Server
- [Ton über Discord](docs/DISCORD.md): Bot einrichten

## Lizenz

Der Code steht unter der [AGPL-3.0](LICENSE). Name und Logo gehören [nicht dazu](marke/README.md).

TeleJam gehört nicht zu Netflix, Amazon, YouTube oder Discord und wird von ihnen nicht unterstützt. Filmdaten kommen von [TMDB](https://www.themoviedb.org), Angaben zur Verfügbarkeit von JustWatch und Film-Links von [Wikidata](https://www.wikidata.org).

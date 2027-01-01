# Plugin in die Stores bringen

Alles zum Einreichen. Zuerst `npm run build:stores`, dann liegen die Pakete in `store/pakete`. Bei jeder neuen Version vorher `version` in `apps/extension/package.json` erhöhen.

**Erst einreichen, wenn https://telejam.tv offen ist.** Prüfer müssen Seite und Datenschutzerklärung ohne Passwort öffnen können.

| Store | Konto | Kosten | Paket |
|---|---|---|---|
| [Chrome Web Store](https://chrome.google.com/webstore/devconsole), auch für Brave, Edge und Opera | Google | einmalige Gebühr | `telejam-chrome.zip` |
| [Firefox Add-ons](https://addons.mozilla.org/developers/) | Mozilla | keine | `telejam-firefox.zip`, dazu `telejam-firefox-quellcode.zip` |
| [Edge Add-ons](https://partner.microsoft.com/dashboard/microsoftedge/) (freiwillig) | Microsoft | keine | `telejam-chrome.zip` |

Sind die Plugins freigegeben, kommen ihre Adressen auf dem Server als `CHROME_STORE_URL` und `FIREFOX_STORE_URL` in die `.env`. Danach zeigt /plugin die Store-Knöpfe statt der Testversion.

## Eintrag

**Name:** TeleJam

**Kurzbeschreibung** (höchstens 132 Zeichen)
> Schaut Filme bei Netflix und Prime Video synchron, mit Chat und Host neben dem Bild.

**Beschreibung**
> Einer drückt Play, alle jammen mit.
>
> Mit TeleJam schaut ihr Filme zur selben Zeit, jeder auf seinem eigenen Bildschirm. Ein Host startet den Film, und bei allen läuft er auf derselben Stelle. Pausiert der Host, pausieren alle. Spult er, springen alle mit.
>
> Das Plugin
> • öffnet den Film zum Start, mit Countdown für alle
> • hält deinen Player auf der Stelle des Hosts
> • zeigt Chat und Reaktionen direkt neben dem Film, auch im Vollbild
> • lässt dich jederzeit allein pausieren und wieder aufholen
>
> Du brauchst ein kostenloses Konto auf telejam.tv und für Netflix oder Prime Video dein eigenes Abo. TeleJam überträgt und speichert keine Filme.
>
> TeleJam ist Open Source: https://github.com/Drnknnn/telejam
>
> TeleJam gehört nicht zu Netflix oder Amazon und wird von ihnen nicht unterstützt.

**Kategorie:** Chrome „Unterhaltung“, Firefox „Fotos, Musik & Videos“ · **Sprache:** Deutsch · **Website:** https://telejam.tv · **Hilfe:** https://github.com/Drnknnn/telejam/issues · **Datenschutz:** https://telejam.tv/datenschutz · **Lizenz (Firefox):** AGPL-3.0

**Bilder:** `store/bilder/` (1280 × 800), Symbol `apps/extension/public/icon/128.png`, Werbebilder `marke/social/chrome-store-*.png`

## Chrome: Datenschutz-Seite

**Alleiniger Zweck**
> Filme bei Netflix und Prime Video gemeinsam und synchron schauen, mit Chat neben dem Film.

| Berechtigung | Begründung |
|---|---|
| `storage` | Merkt sich den laufenden Jam, damit er nach einem Neustart des Browsers weitergeht. |
| `alarms` | Weckt das Plugin jede Minute, damit die Verbindung während des Films bestehen bleibt. |
| `scripting` | Meldet das Plugin direkt nach der Installation in schon offenen Tabs von telejam.tv an. Läuft auf keiner anderen Seite. |
| Host `telejam.tv` | Nimmt dort den Beitritt zu einem Jam entgegen und verbindet sich mit dem Server. |
| Content Scripts auf Netflix, Prime Video und Amazon | Steuern den Player (Start, Pause, Stelle) und zeigen Chat und Countdown neben dem Film. Amazon ist dabei, weil Prime Video dort läuft. |

**Remote-Code:** Nein.

**Datennutzung**, ankreuzen: Persönliche Kommunikation (Chat), Webprotokoll (Link zum Film des Hosts), Nutzeraktivität (Play, Pause, Stelle im Film). Alle drei Zusicherungen darunter treffen zu: kein Verkauf, keine fremden Zwecke, keine Bonitätsprüfung.

## Hinweise für die Prüfer (Chrome: Testanleitung, Firefox: Notes to reviewer)

> 1. Create a free account at https://telejam.tv/register (or use the test account below).
> 2. Without a Netflix subscription: open https://telejam.tv/plugin. The page shows "Das Plugin ist aktiv", so the extension is connected.
> 3. With Netflix or Prime Video: open "Jam planen", pick a film and Netflix, choose "Sofort" and "Lobby öffnen", then "Film starten". A new tab opens the film with a countdown and the chat sidebar. Pause or seek: a second account in the same lobby follows.
>
> The extension never reads Netflix or Amazon credentials. It only controls the video element and, on Netflix, calls the page's own player to seek.
> Source and build steps (Firefox): store/BAUEN.md in the source package.

Das Testkonto legst du selbst an und trägst Name und Passwort nur im Formular des Stores ein, nie hier.

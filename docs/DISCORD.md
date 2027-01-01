# Ton über Discord

In der Beta hört man den Host über Discord. Eigene Server für Ton und Bild sind eine spätere Ausbaustufe, der Code dafür bleibt. Ohne die vier Angaben unten ist Discord aus, und Mikro und Webcam von TeleJam sind wieder da.

**Die Regel:** Die Lobby öffnet nach der Uhr. Der Discord-Raum öffnet, sobald der Host in der Lobby und in Discord ist, und schließt mit dem Jam.

## Zuschauer

1. Jam anklicken, die Lobby öffnet sich.
2. Ein Popup zeigt immer den nächsten Schritt: Discord verbinden (einmalig), Plugin installieren (einmalig), Discord öffnen und dem **Foyer** beitreten (einmal am Abend). Den letzten Schritt erlaubt Discord keinem Bot.
3. Der Bot holt ihn in den Raum, das Popup schließt sich. Ist der Host noch nicht da, wartet er, wo er ist.
4. „Film öffnen“ klickt er selbst. Hat er schon vor dem Start gewartet, öffnet sich der Film von selbst.
5. Nach dem Jam landen alle im Foyer, und der Raum wird gelöscht. Beim nächsten Jam braucht es keinen Klick mehr.

Der Bot holt auch aus anderen Sprachkanälen des Servers, aber nur einmal je Jam. Wer den Raum danach verlässt, wird nicht zurückgeholt.

## Host

- **Sofort:** Die Lobby ist gleich offen. Der Raum öffnet sich, sobald er in Discord ist.
- **Später:** Die Lobby öffnet 30 Minuten vor der Startzeit, auch ohne ihn. Der Raum folgt, sobald er da ist.

## Mitreden

Der Host kann bis zu vier Leute zum Mitreden holen, auch mitten im Film.

1. Er klickt in der Zuschauerliste auf „Mitreden lassen“, oder im Chat auf den Namen.
2. Die Person nimmt an oder lehnt ab. Vorher hört sie niemand. Ohne Discord führt die Anfrage zuerst zu „Discord verbinden“.
3. Der Bot gibt ihr im Raum das Rederecht. Gilt es dort nicht sofort, schiebt er sie einmal kurz ins Foyer und zurück.
4. Beide können es jederzeit beenden. Wer gesperrt wird, verliert es.

Es gilt nur für diesen Jam und übersteht Neuladen und einen Neustart des Servers. Den Film steuert weiter nur der Host, und Mods können niemanden einladen.

## Wenn etwas schiefgeht

| Fall | Was passiert |
|---|---|
| Host startet ohne Discord | Hinweis „Dich hört noch niemand“, der Film startet trotzdem |
| Host fliegt aus Discord | Film und Raum bleiben, neben dem Film steht „Der Host ist gerade nicht im Ton“ |
| Host ist mitten im Jam ganz weg | Nach 15 Minuten endet der Jam |
| Host kommt nicht | 30 Minuten nach der Startzeit verfällt der Jam. Ist er in der Lobby, darf er sich Zeit lassen |
| Zuschauer ohne Discord | Schaut und chattet mit, hört den Host aber nicht |

Im Raum sprechen nur der Host und seine Gäste. Schreiben, Kamera und Soundboard sind gesperrt. Andere Mitglieder des Servers sehen den Raum nicht. Wer im Kanal des Hosts gesperrt ist, landet im Foyer.

## Einrichten

Den Bot-Schlüssel und das Client Secret nur in `apps/web/.env.local` eintragen, nie in einen Chat oder ins Repo.

1. **Testserver:** In Discord links auf das Plus, „Selbst erstellen“. Danach in den Discord-Einstellungen unter „Erweitert“ den Entwicklermodus einschalten, mit rechts auf den Server klicken und „Server-ID kopieren“. Das ist `DISCORD_GUILD_ID`.
2. **App:** Im [Entwicklerportal](https://discord.com/developers/applications) „New Application“ wählen und zum Beispiel „TeleJam Test“ nennen.
3. **OAuth2:** Die „Client ID“ ist `DISCORD_CLIENT_ID`, das „Client Secret“ ist `DISCORD_CLIENT_SECRET`. Unter „Redirects“ genau diese Adresse eintragen und speichern: `http://localhost:3000/discord/callback`
4. **Bot:** „Reset Token“ klicken. Der Wert ist `DISCORD_BOT_TOKEN`. Die „Privileged Gateway Intents“ bleiben aus.
5. **Einladen:** Diese Adresse mit der eigenen Client ID öffnen und den Testserver wählen:
   `https://discord.com/oauth2/authorize?client_id=CLIENT_ID&scope=bot&permissions=4948090752593`
6. In `apps/web/.env.local` eintragen und den Server neu starten:

```
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
DISCORD_BOT_TOKEN=
DISCORD_GUILD_ID=
```

Steht danach `Discord: bereit auf „…“` im Protokoll, klappt die Verbindung. Der Bot hat dann die Kategorie „TeleJam“ mit dem Foyer angelegt. Fehlt etwas, steht dort der Grund.

## Auf dem Live-Server

Den Bot darf immer nur **ein** TeleJam nutzen. Zwei gleichzeitig, etwa lokal und live, würden sich gegenseitig die Leute verschieben. Zum Entwickeln daher die vier Werte lokal leer lassen oder einen eigenen Testserver mit eigener App nehmen.

1. Im Entwicklerportal unter „OAuth2“ zusätzlich `https://telejam.tv/discord/callback` als Redirect eintragen.
2. Die Werte aus der lokalen Datei übertragen, in PowerShell:

```powershell
Select-String '^DISCORD_[A-Z_]+=' apps/web/.env.local | ForEach-Object Line | ssh SERVER telejam-discord
```

Kennt die Datenbank Foyer und Kategorie noch nicht, legt der Bot beides neu an. Die Kennungen stehen in `discord_channels`.

## Ausprobieren

Zum Zuhören braucht es ein zweites Discord- und TeleJam-Konto, am einfachsten in einem zweiten Chrome-Profil.

Der Test `npm run test:e2e -- discord` läuft gegen ein nachgestelltes Discord (`scripts/discord-mock.mjs`). Am echten muss sich noch zeigen:

- Hört man im unsichtbaren Raum alles, wenn der Bot einen dorthin verschiebt?
- Darf der Host nach dem Verschieben aus dem stummen Foyer sofort sprechen?
- Wie groß ist die Verzögerung der Stimme zum Film?

## Grenzen

- Ein Discord-Server hat höchstens 500 Kanäle, also knapp so viele Jams gleichzeitig.
- Der Bot fasst nur Kanäle an, die er selbst angelegt hat. Die Liste steht in der Tabelle `discord_channels`.
- Sprachkanäle sind für kleine und mittlere Runden. Für sehr große gibt es bei Discord Stage-Kanäle, die wir noch nicht nutzen.

## Discords Regeln

Geprüft am 1. Januar 2027 gegen [Developer Policy](https://support-dev.discord.com/hc/en-us/articles/8563934450327) und [Developer Terms](https://support-dev.discord.com/hc/en-us/articles/8562894815383). So halten wir sie ein:

- Konto verbinden und Aufnahme auf den Server nur nach ausdrücklicher Zustimmung bei Discord, der Bot schreibt niemandem.
- Wir fragen nur `identify` und `guilds.join` ab und machen den Schlüssel von Discord danach ungültig.
- Kennung und Name liegen verschlüsselt in der Datenbank (`discord/vault.ts`). „Verbindung trennen“ und „Konto löschen“ entfernen sie sofort.
- Der Bot liest keine Nachrichten und nimmt nichts auf.
- Probleme lassen sich ohne Konto unter `/melden` melden, die Datenschutzerklärung steht unter `/datenschutz`.

Im Entwicklerportal gehören unter „General Information“ die Adressen von Nutzungsbedingungen und Datenschutzerklärung eingetragen.

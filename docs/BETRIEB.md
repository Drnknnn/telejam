# Betrieb auf einem gemeinsamen VPS

So läuft telejam.tv: in Docker auf einem Server neben anderen Projekten, hinter einem Caddy, der dort schon läuft, und hinter Cloudflare. Für einen eigenen Server nur für TeleJam reicht die Anleitung in der [README](../README.md#auf-dem-server).

| Umgebung | Adresse | Ordner | Port |
|---|---|---|---|
| live | telejam.tv | `/srv/telejam` | 3200 |
| staging | staging.telejam.tv | `/srv/telejam-staging` | 3201 |

Beide haben eine eigene Datenbank. Staging läuft mit eingebautem Login, Demo-Player und Testdaten, ohne Clerk und ohne Discord, und bleibt immer hinter dem Passwort.

## Neuen Stand aufspielen

1. Committen und pushen.
2. `bash scripts/deploy.sh staging`, dort ausprobieren. Das passende Plugin gibt es unter https://staging.telejam.tv/plugin.
3. `bash scripts/deploy.sh live`

Das SSH-Ziel steht in der Datei `.ssh-ziel` im Projektordner, sie kommt nicht ins Repo. Läuft etwas schief, liegt der Stand davor im Ordner `vorher` neben `app`.

## Befehle auf dem Server

| Befehl | Zweck |
|---|---|
| `telejam-betreiber` | Impressum, Datenschutz und die Adresse hinter dem Ko-fi-Button eintragen |
| `telejam-clerk` | Schlüssel von Clerk eintragen, auch beim Wechsel in den Echtbetrieb |
| `telejam-discord` | Angaben zu Discord eintragen, siehe [DISCORD.md](DISCORD.md) |
| `telejam-tuer auf` / `zu` / `status` | Für alle öffnen oder das Passwort wieder davorsetzen |
| `telejam-backup` | Datenbank sofort sichern, läuft sonst jede Nacht |

`telejam-tuer auf` prüft vorher, ob Impressum, Echtbetrieb von Clerk und ein Admin da sind.

| Auf dem Server | Inhalt |
|---|---|
| `/srv/telejam/app` | Laufender Stand, in `.env` die Schlüssel |
| `/etc/caddy/extra/telejam.caddy` | Adressen, Vorlage: `docker/vps/Caddyfile` |
| `/etc/caddy/telejam-tuer.zu` | Der Passwortschutz, Vorlage: `docker/vps/tuer.conf` |
| `/etc/telejam/zugang.txt` | Name und Passwort für den Zugang |
| `/var/lib/telejam/backup` | Tägliche Sicherung der Live-Datenbank, 14 Tage. Sie liegt bisher nur auf diesem Server |

## Start für alle

1. `telejam-betreiber`
2. Clerk in den Echtbetrieb bringen, dann `telejam-clerk`. Testkonten werden dabei gelöscht, danach neu registrieren.
3. `telejam-tuer auf`
4. Plugin in den Stores einreichen, siehe [store/README.md](../store/README.md).

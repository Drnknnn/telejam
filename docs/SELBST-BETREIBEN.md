# Selbst betreiben

TeleJam läuft mit Docker, lokal oder auf einem eigenen Server. Du brauchst Docker mit Compose ab Version 2.24.

## Lokal

```sh
cp .env.example .env
```

In `.env` füllst du `AUTH_SECRET` und `POSTGRES_PASSWORD` aus. Danach:

```sh
docker compose up -d --build
```

TeleJam läuft auf http://localhost:3000. `docker compose down` hält es an, die Daten bleiben erhalten. Mit `-v` dahinter werden sie gelöscht.

## Auf einem Server

1. Die Domain zeigt auf den Server, und die Ports 80 und 443 sind offen.
2. In `.env` sind zusätzlich ausgefüllt: `COMPOSE_FILE`, `DOMAIN`, die Angaben fürs Impressum (`OPERATOR_…`) und `ADMIN_USERS`. Fehlt das Impressum oder ein Admin, startet TeleJam nicht.
3. `docker compose up -d --build`

Um HTTPS kümmert sich der mitgelieferte Caddy. Das Plugin wird für deine Adresse gleich mitgebaut und steht auf deiner Seite unter `/plugin` bereit. Ob alles läuft, zeigt `/api/health`.

Zum Aktualisieren: `git pull`, dann noch einmal Schritt 3. Starte den Container `web` nur einmal, die offenen Räume liegen in seinem Arbeitsspeicher.

**Bevor andere deine Seite nutzen:**

- Die Datenschutzerklärung beschreibt unseren Betrieb. Passe sie an deinen an und lass sie prüfen.
- Gib deiner Fassung einen eigenen Namen und ein eigenes Logo, siehe [marke/README.md](../marke/README.md).
- Hast du den Code verändert, verlinke ihn über `SOURCE_URL`. Das verlangt die Lizenz.

## Anmeldung

Ohne weitere Angaben läuft der eingebaute Login. Trägst du beide Schlüssel von [Clerk](https://clerk.com) ein, übernimmt Clerk. Bestehende Konten ziehen beim Wechsel nicht mit um.

## Rollen

| Rolle | Gilt für | Darf |
|---|---|---|
| Mod | den Kanal eines Hosts | Nachrichten löschen, Zuschauer im Chat sperren, den Chat bremsen |
| Moderator | die ganze Seite | überall moderieren, Jams beenden, Konten sperren, Meldungen bearbeiten |
| Admin | die ganze Seite | zusätzlich Rollen vergeben und das Dauerkino verwalten |

Mods ernennt der Host selbst. Die ersten Admins stehen in `ADMIN_USERS`, alle weiteren Rollen vergeben sie auf der Seite unter `/verwaltung`.

## Dauerkino

In diesen Räumen laufen kostenlose YouTube-Filme, jeder ab der vollen Stunde und dazwischen Pausenbilder. Räume und Programm stellen Admins unter `/verwaltung/dauerkino` zusammen. `DAUERKINO=0` schaltet es ab.

Nimm nur Filme von Kanälen, die die Rechte daran haben, und keine ab 16 oder 18: Eine Altersprüfung gibt es nicht.

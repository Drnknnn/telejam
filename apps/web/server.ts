import nextEnv from "@next/env";
import next from "next";
import { createServer } from "node:http";

const dev = process.env.NODE_ENV !== "production";
const { loadedEnvFiles } = nextEnv.loadEnvConfig(process.cwd(), dev);

const { migrateDb } = await import("./src/server/db");
const { completeFilms, refreshFilms, seedFilms } = await import("./src/server/films");
const { createRealtime } = await import("./src/server/realtime");
const { authSecret, clerkKeys, dauerkinoEnabled, discordKeys } = await import("./src/server/env");
const { createHostWatch } = await import("./src/server/host-watch");
const { cleanUp } = await import("./src/server/reports");
const { appointAdmins } = await import("./src/server/staff");

authSecret();
clerkKeys();
const discord = discordKeys();
const port = Number(process.env.PORT ?? 3000);
await migrateDb();
await seedFilms();
if (discord) await (await import("./src/server/discord/vault")).sealOldLinks();

const tidy = () => {
  void cleanUp().catch((error: Error) => console.warn(`Aufräumen fehlgeschlagen: ${error.message}`));
  void completeFilms()
    .then(refreshFilms)
    .catch((error: Error) => console.warn(`Filmdaten nicht erneuert: ${error.message}`));
};
tidy();
setInterval(tidy, 24 * 60 * 60_000).unref();

const server = createServer();
// Next.js lauscht sonst selbst auf alle Upgrades und stört /ws. Deshalb bekommt es einen eigenen Empfänger,
// an den wir alles andere weitergeben. app.getUpgradeHandler() reicht nicht: Es verwirft die Live-Updates von
// `next dev`, und ohne die wird im Browser keine Seite interaktiv.
const nextUpgrades = createServer();
const app = next({ dev, port, httpServer: nextUpgrades });
await app.prepare();
// Ändert sich .env.local im laufenden Betrieb, setzt Next.js die Umgebung auf den Stand vor dem Laden zurück.
// Seine eigenen Schalter kamen erst danach dazu und gingen sonst verloren.
const fromFiles = new Set(loadedEnvFiles.flatMap((file) => Object.keys(file.env)));
nextEnv.updateInitialEnv(Object.fromEntries(Object.entries(process.env).filter(([key]) => !fromFiles.has(key))));
const handle = app.getRequestHandler();
const { hub, upgrade: upgradeRoom } = createRealtime();

server.on("request", (req, res) => void handle(req, res));
server.on("upgrade", (req, socket, head) => {
  if (req.url?.split("?")[0] === "/ws") upgradeRoom(req, socket, head);
  // Vor der ersten Anfrage hört Next.js noch nicht zu. Der Browser verbindet dann neu.
  else if (!nextUpgrades.emit("upgrade", req, socket, head)) socket.destroy();
});
server.listen(port, () => console.log(`TeleJam läuft auf http://localhost:${port}`));
const watchHosts = createHostWatch(hub);
const appoint = () => void appointAdmins().catch((error: Error) => console.warn(`Admins nicht eingetragen: ${error.message}`));
appoint();
setInterval(appoint, 60_000).unref();
setInterval(() => void watchHosts().catch((error: Error) => console.warn(`Host-Prüfung: ${error.message}`)), 30_000).unref();
if (dauerkinoEnabled()) {
  const { createDauerkino } = await import("./src/server/dauerkino");
  const tick = createDauerkino(hub);
  const run = () => void tick().catch((error: Error) => console.warn(`Dauerkino: ${error.message}`));
  run();
  setInterval(run, 2000).unref();
}
// Ohne Discord läuft alles andere normal weiter.
if (discord)
  void import("./src/server/discord/bot")
    .then(({ startDiscord }) => startDiscord(hub, discord))
    .catch((error: Error) => console.error(`Discord ist nicht verbunden: ${error.message}`));

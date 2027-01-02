/**
 * Filmabende mit echten Browsern samt Plugin. Drei Abläufe gleichzeitig: Demo-Player sowie
 * Attrappen von Netflix und Amazon, die unter den echten Adressen ausgeliefert werden.
 * Vorher bauen: npm run build. Start: npm run test:e2e
 */
import { chromium } from "playwright-core";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DISCORD, startDiscordMock } from "./discord-mock.mjs";
import { mockAmazon, mockNetflix, mockYouTube } from "./film-mocks.mjs";
import { chromiumPath } from "./chromium.mjs";

const ORIGIN = "http://localhost:3000";
/** --dev prüft den Entwicklungsserver statt der gebauten Version. */
const DEV = process.argv.includes("--dev");
const EXTENSION = resolve("apps/extension/.output/chrome-mv3");
const SHOTS = resolve("test-results");
const work = mkdtempSync(join(tmpdir(), "flickmates-e2e-"));
mkdirSync(SHOTS, { recursive: true });

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail === "" ? "" : ` (${detail})`}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Zustand aller Film-Tabs, wenn eine Prüfung scheitert. */
async function describe() {
  for (const c of contexts)
    for (const p of c.pages().filter((p) => !p.url().startsWith(ORIGIN) || p.url().includes("/demo/")))
      console.log("     ", p.url().slice(0, 80), await p.evaluate(() => {
        const v = document.querySelector("video");
        const o = document.querySelector("flickmates-overlay");
        return JSON.stringify({ t: v?.currentTime, paused: v?.paused, ready: v?.readyState, dur: v?.duration, overlay: o && { ...o.dataset }, attached: document.documentElement.hasAttribute("data-flickmates") });
      }).catch((e) => e.message.split("\n")[0]), await p.frameLocator("iframe[title=TeleJam]").getByTestId("sync-status").innerText({ timeout: 800 }).catch(() => "keine Sidebar"));
}
async function until(name, probe, timeout = 10_000, critical = false) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    last = await probe().catch((e) => `Fehler: ${e.message.split("\n")[0]}`);
    if (last === true) return check(name, true);
    await sleep(150);
  }
  check(name, false, JSON.stringify(last));
  await describe();
  if (critical) throw new Error(`Ohne diesen Schritt geht es nicht weiter: ${name}`);
}

if (await fetch(ORIGIN).then(() => true, () => false)) throw new Error("Port 3000 ist belegt. Bitte den Entwicklungsserver stoppen.");
const NAMES = ["demo", "netflix", "prime", "youtube", "spaeter", "testdaten", "discord"];
const wanted = process.argv.slice(2).filter((a) => NAMES.includes(a));
const chosen = wanted.length ? wanted : NAMES;
/** Mit Discord ruhen Mikro und Webcam von TeleJam, deshalb läuft dieser Abend auf einem eigenen Server. */
const withDiscord = chosen.join() === "discord";
const discord = withDiscord ? await startDiscordMock() : null;
const discordEnv = { DISCORD_ORIGIN: DISCORD.origin, DISCORD_CLIENT_ID: DISCORD.bot, DISCORD_CLIENT_SECRET: "test", DISCORD_BOT_TOKEN: DISCORD.token, DISCORD_GUILD_ID: DISCORD.guild };
const server = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
  cwd: resolve("apps/web"),
  env: { ...process.env, NODE_ENV: DEV ? "development" : "production", DEMO_PLAYER: "1", TMDB_API_KEY: "", DATA_DIR: join(work, "db"), DATABASE_URL: "", APP_URL: ORIGIN, ...(withDiscord ? discordEnv : Object.fromEntries(Object.keys(discordEnv).map((key) => [key, ""]))) },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));

const contexts = [];
const pageErrors = [];
let browsers = 0;
async function browserFor(name, prepare, flags = []) {
  const address = `10.0.0.${++browsers}`;
  const context = await chromium.launchPersistentContext(join(work, name), {
    executablePath: chromiumPath(),
    headless: false,
    viewport: { width: 1360, height: 800 },
    args: [
      "--headless=new",
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      // Das künstliche Mikro piept. Ohne Stummschaltung hört man das bei jedem Lauf aus den Lautsprechern.
      "--mute-audio",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      // Der Test soll die echten Dienste nie aufrufen.
      "--host-resolver-rules=MAP *.netflix.com 127.0.0.1:9, MAP *.amazon.de 127.0.0.1:9",
      ...flags,
    ],
  });
  context.on("page", (p) => p.on("pageerror", (e) => pageErrors.push(`${name}: ${e.message}`)));
  contexts.push(context);
  await prepare?.(context);
  const page = context.pages()[0] ?? (await context.newPage());
  page.on("dialog", (d) => d.accept());
  page.setDefaultTimeout(10_000);
  // Sonst greift die Bremse gegen Massen-Registrierung, weil alle Testkonten von einer Adresse kämen.
  await context.setExtraHTTPHeaders({ "x-forwarded-for": address });
  if (DEV) page.setDefaultTimeout(25_000); // Seiten werden erst beim ersten Aufruf übersetzt.
  await page.goto(`${ORIGIN}/register`);
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("E-Mail").fill(`${name}@example.test`);
  const password = `e2e-${crypto.randomUUID()}`;
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Konto erstellen" }).click();
  await page.waitForURL(`${ORIGIN}/`);
  await context.setExtraHTTPHeaders({});
  return { name, context, page, password, address };
}
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const filmPage = (who) => who.context.pages().find((p) => /\/demo\/watch\/|netflix\.com|amazon\.de|www\.youtube\.com|^chrome-error:/.test(p.url()));
const film = (who) =>
  filmPage(who).evaluate(() => {
    const v = document.querySelector("video");
    return { t: v.currentTime, paused: v.paused, rate: v.playbackRate };
  });
const drift = async (a, b) => {
  const [x, y] = await Promise.all([film(a), film(b)]);
  return Math.abs(x.t - y.t);
};
const sidebar = (who) => filmPage(who).frameLocator("iframe[title=TeleJam]");
const status = (who) => sidebar(who).getByTestId("sync-status").innerText();

const overlay = (who, key) => filmPage(who).locator("flickmates-overlay").getAttribute(`data-${key}`, { timeout: 500 });
// Ohne vorherigen Klick blockiert der Browser den Ton. Dann muss der Knopf erscheinen.
const release = async (who) => {
  for (let i = 0; i < 120; i++) {
    if (await overlay(who, "button").catch(() => null)) {
      await filmPage(who).mouse.click(510, 400);
      return "nach Klick";
    }
    if (!(await film(who)).paused) return "von selbst";
    await sleep(200);
  }
  return "gar nicht";
};

/** Anmelden mit falschem und richtigem Passwort. Ohne JavaScript darf nichts in der Adresszeile landen. */
async function login(who) {
  const { context, page } = who;
  await context.clearCookies();
  await page.goto(`${ORIGIN}/login`);
  await page.getByLabel("E-Mail oder Name").fill(who.name);
  await page.getByLabel("Passwort").fill("ganz-falsch-123");
  await page.getByRole("button", { name: "Anmelden" }).click();
  await until("Falsches Passwort wird abgelehnt", async () => (await page.getByText("Name oder Passwort stimmt nicht.").count()) === 1);
  await page.getByLabel("Passwort").fill(who.password);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await until("Anmeldung klappt", async () => page.url() === `${ORIGIN}/`);

  const plain = await context.browser()?.newContext({ javaScriptEnabled: false }).catch(() => null);
  if (!plain) return;
  const old = await plain.newPage();
  await old.goto(`${ORIGIN}/register`);
  await old.getByLabel("Passwort").fill("geheim-123");
  const [button, method] = [old.getByRole("button", { name: "Konto erstellen" }), await old.locator("form[method=post]").count()];
  check("Ohne JavaScript bleibt das Formular gesperrt", (await button.isDisabled()) && method === 1);
  await plain.close();
}

/** Nach dem Anlegen geht zuerst das Teilen-Menü auf. */
async function inNewLobby(host) {
  await host.page.waitForURL(/\/s\//);
  await host.page.getByRole("dialog").getByRole("button", { name: "Schließen" }).click();
}

async function demoEvening() {
  const [host, guest] = await Promise.all([browserFor("Hanna"), browserFor("Gero")]);
  check("Registrierung für beide", true);

  await host.page.goto(`${ORIGIN}/planen`);
  await host.page.getByPlaceholder("Titel suchen").fill("inception");
  await host.page.locator("label", { has: host.page.getByRole("img", { name: "Demo-Player" }) }).click();
  await host.page.getByRole("button", { name: /Inception/ }).click();
  await host.page.getByRole("dialog").getByRole("button", { name: "Netflix" }).click();
  await until("Netflix-Link kommt automatisch", async () => (await host.page.locator("#url").inputValue()) === "https://www.netflix.com/watch/70131314" || (await host.page.locator("#url").inputValue()), 15_000);
  await shot(host.page, "1-planen");
  await host.page.getByRole("button", { name: "Dienst ändern" }).click();
  await host.page.getByRole("dialog").getByRole("button", { name: "Demo-Player" }).click();
  await host.page.getByText("Sofort", { exact: true }).click();
  await host.page.getByLabel("Titel des Jams").fill("Traumebenen-Abend");
  await host.page.getByRole("button", { name: "Lobby öffnen" }).click();
  await inNewLobby(host);
  await guest.page.goto(host.page.url());

  await until("Beide sind mit Plugin in der Lobby", async () => (await guest.page.getByText("· 2 mit Plugin").count()) === 1, 8000, true);
  await host.page.getByRole("button", { name: "Mikro aus" }).click();
  await host.page.getByRole("button", { name: "Webcam aus" }).click();
  const receives = (scope) => async () =>
    scope.locator("video").first().evaluate((v) => {
      const kinds = v.srcObject?.getTracks().filter((t) => !t.muted).map((t) => t.kind).sort().join();
      return (v.videoWidth > 0 && v.currentTime > 0 && kinds === "audio,video") || { w: v.videoWidth, t: v.currentTime, kinds };
    });
  await until("Gast empfängt Webcam und Mikro in der Lobby", receives(guest.page));

  await guest.page.getByPlaceholder("Nachricht schreiben").fill("Popcorn steht bereit");
  await guest.page.keyboard.press("Enter");
  await until("Chat kommt beim Host an", async () => (await host.page.getByText("Popcorn steht bereit").count()) === 1);
  await shot(host.page, "2-lobby-host");
  await shot(guest.page, "3-lobby-gast");

  await host.page.getByRole("button", { name: "Film starten" }).click();
  await until("Film-Tab öffnet sich bei beiden von selbst", async () => Boolean(filmPage(host) && filmPage(guest)), 8000, true);
  await until("Countdown läuft im Film-Tab", async () => Number(await overlay(guest, "count")) > 0);
  await until("Player wartet während des Countdowns", async () => (await film(guest)).paused === true);
  await shot(filmPage(guest), "4-countdown");
  await until("Beide zählen gleich", async () => {
    const counts = await Promise.all([overlay(host, "count"), overlay(guest, "count")]);
    return (counts.every((count) => Number(count) > 0) && Math.abs(counts[0] - counts[1]) <= 1) || counts.join(" / ");
  });

  const how = await Promise.all([release(host), release(guest)]);
  console.log(`     Start: Host ${how[0]}, Gast ${how[1]}`);
  await until("Film läuft bei beiden", async () => !(await film(host)).paused && !(await film(guest)).paused);
  await until("Host führt", async () => (await status(host)).includes("Du steuerst") || (await status(host)));
  await until("Gleichstand unter 0,35 s", async () => { const d = await drift(host, guest); return d < 0.35 || d; }, 25_000);
  await until("Gast empfängt den Host in der Sidebar", receives(sidebar(guest)));
  await shot(filmPage(guest), "5-film-gast");

  await filmPage(host).getByRole("button", { name: "Pause", exact: true }).click();
  await until("Host pausiert, Gast pausiert mit", async () => (await film(guest)).paused === true, 3000);
  await shot(filmPage(guest), "5b-pause");
  await until("Beide stehen auf derselben Stelle", async () => { const d = await drift(host, guest); return d < 0.45 || d; }, 8000);
  await sleep(1200);
  await filmPage(host).getByRole("button", { name: "Abspielen" }).click();
  await until("Host spielt weiter, Gast auch", async () => (await film(guest)).paused === false, 3000);
  await sleep(2500);
  const before = (await film(guest)).t;
  await filmPage(host).getByRole("button", { name: "30 s vor" }).click();
  await until("Host spult vor, Gast springt mit", async () => (await film(guest)).t > before + 25, 6000);
  await until("Danach wieder Gleichstand", async () => { const d = await drift(host, guest); return d < 0.35 || d; }, 25_000);

  await host.page.getByRole("button", { name: "Für alle pausieren" }).click();
  await until("Pause aus dem Host-Studio wirkt bei beiden", async () => (await film(host)).paused && (await film(guest)).paused, 3000);
  await host.page.getByRole("button", { name: "Für alle weiter" }).click();
  await until("Weiter aus dem Host-Studio wirkt bei beiden", async () => !(await film(host)).paused && !(await film(guest)).paused, 3000);
  await sleep(1500);

  await filmPage(guest).getByRole("button", { name: "Pause", exact: true }).click();
  await until("Gast darf allein pausieren", async () => (await status(guest)).includes("gerade allein") || (await status(guest)));
  await sleep(1500);
  check("Host läuft davon unbeeindruckt weiter", !(await film(host)).paused);
  await shot(filmPage(guest), "5c-aufholen");
  await sidebar(guest).getByRole("button", { name: "Aufholen" }).click();
  await until("Gast holt wieder auf", async () => { const d = await drift(host, guest); return (d < 0.35 && !(await film(guest)).paused) || d; }, 25_000);

  await filmPage(guest).close();
  await until("Geschlossener Film-Tab wird gemeldet", async () => (await guest.page.getByRole("button", { name: "Film öffnen" }).count()) === 1);
  await sleep(1000);
  await guest.page.reload();
  await guest.page.getByRole("button", { name: "Film öffnen" }).waitFor();
  await sleep(1500);
  check("Geschlossener Film-Tab bleibt zu, auch nach Neuladen", !filmPage(guest));

  await host.page.getByRole("button", { name: "Beenden", exact: true }).click();
  await until("Ende kommt bei beiden an", async () => (await guest.page.getByRole("heading", { name: "Abspann", exact: true }).count()) === 1 && (await host.page.getByRole("heading", { name: "Abspann", exact: true }).count()) === 1);
  await login(guest);
}

async function plan(who, film, provider, title) {
  await who.page.goto(`${ORIGIN}/planen`);
  // Der Demo-Player ist anfangs nicht eingeschaltet.
  if (provider === "Demo-Player") await who.page.locator("label", { has: who.page.getByRole("img", { name: provider }) }).click();
  await who.page.getByPlaceholder("Titel suchen").fill(film);
  await who.page.getByRole("button", { name: new RegExp(`^${film}`, "i") }).first().click();
  await who.page.getByRole("dialog").getByRole("button", { name: provider }).click();
  await who.page.getByText("Sofort", { exact: true }).click();
  await who.page.getByLabel("Titel des Jams").fill(title);
}
async function openLobby(host, guest) {
  await host.page.getByRole("button", { name: "Lobby öffnen" }).click();
  await inNewLobby(host);
  await guest.page.goto(host.page.url());
  await until("Lobby mit zwei Plugins", async () => (await guest.page.getByText("· 2 mit Plugin").count()) === 1, 8000, true);
}

/** Den ersten Aufruf aus dem Plugin fängt Playwright nicht ab. Die echte Seite ist gesperrt, danach kommt die Attrappe. */
async function useMock(who, url) {
  await filmPage(who).goto(url, { waitUntil: "domcontentloaded" });
}

/** Playwrights eigene Abfragen zählen als Nutzerklick und würden die Tonsperre aufheben, diese hier nicht. */
async function quietly(who, expression) {
  who.cdp ??= await who.context.newCDPSession(filmPage(who));
  const { result } = await who.cdp.send("Runtime.evaluate", { expression, userGesture: false, returnByValue: true });
  return result.value;
}

async function netflixEvening() {
  const [host, guest] = await Promise.all([browserFor("Nora", mockNetflix), browserFor("Nils", mockNetflix)]);
  await plan(host, "Fight Club", "Netflix", "Netflix-Abend");
  const link = host.page.locator("#url");
  await until("Netflix: Link gefunden", async () => (await link.inputValue()).includes("/watch/"), 15_000, true);
  const url = await link.inputValue();
  await openLobby(host, guest);
  await host.page.getByRole("button", { name: "Film starten" }).click();
  await until("Netflix: Film-Tabs offen", async () => Boolean(filmPage(host) && filmPage(guest)), 8000, true);
  await Promise.all([useMock(host, url), useMock(guest, url)]);
  const count = (who) => quietly(who, "Number(document.querySelector(\"flickmates-overlay\")?.dataset.count)");
  await until("Netflix: Countdown läuft", async () => (await count(host)) > 0 && (await count(guest)) > 0);
  await shot(filmPage(guest), "4b-ton-freigeben");
  for (const who of [host, guest]) await filmPage(who).mouse.click(510, 712);
  await until("Netflix: Klick im Countdown gibt den Ton frei, Film startet ohne Knopf", async () => !(await film(host)).paused && !(await film(guest)).paused, 25_000, true);
  check("Netflix: pünktlicher Start", (await film(guest)).t < 3, (await film(guest)).t);
  await until("Netflix: Host führt", async () => (await status(host)).includes("Du steuerst") || (await status(host)));
  await filmPage(host).evaluate(() => window.mock.userSeek(300));
  await until("Netflix: Gast springt mit", async () => (await film(guest)).t > 295, 8000);
  await until("Netflix: Gleichstand", async () => { const d = await drift(host, guest); return d < 0.35 || d; }, 25_000);
  await until("Netflix: Sidebar lädt trotz strenger Seitenregeln", async () => (await status(guest)).includes("Synchron") || (await status(guest)));
  const box = await filmPage(guest).evaluate(() => document.querySelector(".watch-video").getBoundingClientRect().width);
  check("Netflix: Player macht Platz für die Sidebar", box === 1360 - 340, box);
  await filmPage(guest).getByRole("button", { name: "Vollbild" }).click();
  await until("Netflix: Sidebar bleibt im Vollbild", () => filmPage(guest).evaluate(() => document.fullscreenElement === document.documentElement));
  await shot(filmPage(guest), "6-netflix-attrappe");
  const crashed = await Promise.all([host, guest].map((w) => filmPage(w).evaluate(() => window.mock.crashed)));
  check("Netflix: nie an der Schnittstelle vorbei gesprungen", !crashed.includes(true));
  await filmPage(guest).evaluate(() => window.mock.nextTitle());
  await until("Netflix: nächster Titel wird nicht mitgesteuert", async () => !(await status(guest)).includes("Synchron"), 4000);
}

async function primeEvening() {
  const [host, guest] = await Promise.all(
    ["Pia", "Paul"].map((name) => browserFor(name, mockAmazon, ["--autoplay-policy=user-gesture-required"])),
  );
  await plan(host, "Knives Out", "Prime Video", "Prime-Abend");
  // Nach der Suche steht dort entweder „Link ändern“ oder das Feld für den Link.
  await host.page.locator("#url:visible, button:visible:text-is('Link ändern')").first().waitFor({ timeout: 15_000 });
  const known = await host.page.locator("#url").inputValue();
  await openLobby(host, guest);
  const own = await host.context.newPage();
  const url = known || "https://www.amazon.de/gp/video/detail/B0FLICKTEST/ref=atv";
  await own.goto(url);
  if (!known) await until("Prime: Link wird aus dem offenen Film übernommen", async () => (await host.page.getByText("Link zum Film fehlt").count()) === 0);
  await until("Prime: offener Tab wird übernommen", async () => (await sidebar(host).getByText("Prime-Abend").count()) === 1);
  await host.page.getByRole("button", { name: "Film starten" }).click();
  await until("Prime: Gast bekommt den Film-Tab", async () => Boolean(filmPage(guest)), 8000, true);
  await useMock(guest, url);
  check("Prime: Host behält einen einzigen Film-Tab", host.context.pages().filter((p) => p.url().includes("amazon")).length === 1);
  await until("Prime: Knopf erscheint, wenn der Browser den Ton sperrt", async () => {
    const label = await quietly(guest, "document.querySelector(\"flickmates-overlay\")?.dataset.button");
    return label === "Klicken und mitjammen" || label;
  }, 25_000);
  await filmPage(guest).mouse.click(510, 400);
  await release(host);
  await until("Prime: läuft danach synchron", async () => { const d = await drift(host, guest); return (d < 0.35 && !(await film(guest)).paused && !(await film(host)).paused) || d; }, 25_000);
}

/**
 * Ein Video mit Altersbeschränkung läuft nicht in der Lobby, sondern auf der Seite von YouTube.
 * YOUTUBE_ECHT=1 nimmt dafür die echte Seite, dort lässt sich aber keine Werbung auslösen und nur wenig spulen.
 */
async function youtubeEvening() {
  const real = Boolean(process.env.YOUTUBE_ECHT);
  const flags = real ? [] : ["--host-resolver-rules=MAP *.youtube.com 127.0.0.1:9"];
  const [host, guest] = await Promise.all(["Yara", "Yusuf"].map((name) => browserFor(name, (context) => mockYouTube(context, real), flags)));
  const url = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";
  await host.page.goto(`${ORIGIN}/planen`);
  await host.page.getByPlaceholder("Titel suchen").fill(url);
  await until("YouTube: Hinweis beim Planen", async () => (await host.page.getByText("Dieses Video läuft nur direkt auf YouTube.").count()) === 1, 12_000, true);
  await host.page.getByText("Sofort", { exact: true }).click();
  await host.page.getByLabel("Titel des Jams").fill("YouTube-Abend");
  await shot(host.page, "y1-planen");
  await openLobby(host, guest);
  await until("YouTube: Lobby sagt, was man braucht", async () => (await guest.page.getByText("Dieser Film läuft direkt auf YouTube.").count()) === 1);
  check("YouTube: kein Player in der Lobby", (await guest.page.getByTestId("youtube").count()) === 0);
  await shot(guest.page, "y2-lobby");
  await host.page.getByRole("button", { name: "Film starten" }).click();
  await until("YouTube: Film-Tabs offen", async () => Boolean(filmPage(host) && filmPage(guest)), 8000, true);
  if (!real) await Promise.all([useMock(host, url), useMock(guest, url)]);
  await until("YouTube: Countdown läuft", async () => Number(await overlay(guest, "count")) > 0, 12_000);
  await shot(filmPage(guest), "y3-countdown");
  const how = await Promise.all([release(host), release(guest)]);
  console.log(`     YouTube-Start: Host ${how[0]}, Gast ${how[1]}`);
  await until("YouTube: Film läuft bei beiden", async () => !(await film(host)).paused && !(await film(guest)).paused, 15_000, true);
  await until("YouTube: Host führt", async () => (await status(host)).includes("Du steuerst") || (await status(host)));
  await until("YouTube: Gleichstand", async () => { const d = await drift(host, guest); return d < 0.35 || d; }, 25_000);
  const size = await filmPage(guest).evaluate(() => {
    const v = document.querySelector("#movie_player video").getBoundingClientRect();
    const top = document.elementFromPoint(300, 20);
    return [v.left, v.top, v.width, v.height, Boolean(top?.closest("#movie_player"))].join();
  });
  check("YouTube: Film füllt den Platz neben der Sidebar", size === "0,0,1020,800,true", size);
  await shot(filmPage(guest), "y4-film");
  const userDoes = (who, what) => filmPage(who).evaluate((code) => void new Function("v", code)(document.querySelector("#movie_player video")), what);
  await userDoes(host, "v.pause()");
  await until("YouTube: Pause wirkt bei beiden", async () => (await film(guest)).paused, 4000);
  await sleep(1200);
  await userDoes(host, "v.play()");
  await until("YouTube: Weiter wirkt bei beiden", async () => !(await film(guest)).paused, 4000);
  await sleep(1500);
  // Weiter vorn lädt YouTube in Testbrowsern nichts nach, auch ohne Plugin.
  const goal = real ? 50 : 200;
  await userDoes(host, `document.querySelector('#movie_player').seekTo(${goal}, true)`);
  await until("YouTube: Gast springt mit", async () => (await film(guest)).t > goal - 2, 8000);
  await until("YouTube: danach wieder Gleichstand", async () => { const d = await drift(host, guest); return d < 0.35 || d; }, 25_000);
  if (!real) {
    await filmPage(guest).evaluate(() => window.mock.ad(5));
    await sleep(2500);
    check("YouTube: Werbung beim Gast hält den Host nicht auf", !(await film(host)).paused && (await film(guest)).t < 10, (await film(guest)).t);
    await until("YouTube: Gast holt nach der Werbung auf", async () => { const d = await drift(host, guest); return (d < 0.35 && (await status(guest)).includes("Synchron")) || d; }, 25_000);
    await filmPage(host).evaluate(() => window.mock.ad(5));
    await until("YouTube: Werbung beim Host lässt alle warten", async () => (await film(guest)).paused, 4000);
    await until("YouTube: danach geht es bei beiden weiter", async () => { const d = await drift(host, guest); return (d < 0.35 && !(await film(guest)).paused && !(await film(host)).paused && (await film(host)).t > 200) || d; }, 25_000);
    const touched = await Promise.all([host, guest].map((w) => filmPage(w).evaluate(() => window.mock.touched || window.mock.crashed)));
    check("YouTube: in der Werbung wird nie gespult, sonst nur über den Player der Seite", !touched.includes(true));
  }
  await filmPage(guest).evaluate(() => history.pushState({}, "", "/watch?v=bB9zAcIEgGc"));
  await until("YouTube: ein anderes Video im Film-Tab wird nicht mitgesteuert", async () =>
    !(await status(guest)).includes("Synchron") && (await filmPage(guest).evaluate(() => getComputedStyle(document.body).visibility)) === "visible", 4000);
  const other = await guest.context.newPage();
  await other.goto("https://www.youtube.com/watch?v=bB9zAcIEgGc", { waitUntil: "domcontentloaded" });
  await sleep(2500);
  check("YouTube: andere Videos bleiben unberührt", !(await other.evaluate(() => document.documentElement.hasAttribute("data-flickmates"))));
  await other.close();
}

/** Wer die Lobby vor dem Start verlässt oder erst später kommt, landet in der Lobby. Der Film öffnet sich nur per Knopf. */
async function lateEvening() {
  const [host, guest, offline] = await Promise.all(["Lena", "Luis", "Lutz"].map((name) => browserFor(name)));
  await plan(host, "Knives Out", "Demo-Player", "Später-Abend");
  await openLobby(host, guest);
  const lobby = host.page.url();
  await offline.page.goto(lobby);
  await until("Später: Dritter in der Lobby", async () => (await host.page.getByText("· 3 mit Plugin").count()) === 1, 8000, true);
  await Promise.all([guest, offline].map(async ({ page }) => {
    await page.goto(`${ORIGIN}/u/Lena`);
    await page.getByRole("button", { name: "Folgen", exact: true }).click();
    await page.getByRole("button", { name: "Du folgst" }).waitFor();
  }));
  await offline.context.setOffline(true);
  await host.page.getByRole("button", { name: "Film starten" }).click();
  await until("Später: Host bekommt seinen Film", async () => Boolean(filmPage(host)), 8000, true);
  await sleep(3000);
  check("Später: Lobby verlassen, also öffnet sich nichts", !filmPage(guest));
  await offline.context.setOffline(false);
  await Promise.all([[guest, "Luis"], [offline, "Lutz, beim Start ohne Netz"]].map(async ([who, name]) => {
    const { page } = who;
    await page.goto(`${ORIGIN}/stoebern`);
    await page.locator(`a[href="${new URL(lobby).pathname}"][title^="Lena"]`).first().click();
    const open = page.getByRole("button", { name: "Film öffnen" });
    await page.locator("[data-lobby]").waitFor();
    await sleep(5000);
    check(`Später: Klick aufs Profilbild links führt nur in die Lobby (${name})`, !filmPage(who));
    await page.reload();
    await page.locator("[data-lobby]").waitFor();
    await sleep(2500);
    check(`Später: Neuladen der Lobby öffnet nichts (${name})`, !filmPage(who));
    if (filmPage(who)) return;
    await open.click();
    await until(`Später: Der Knopf öffnet den Film (${name})`, async () => Boolean(filmPage(who)), 8000, true);
  }));
}

/** Das Willkommens-Popup kommt auf der Startseite genau einmal. Plakate führen direkt zum Planen. */
async function welcome(page) {
  const popup = page.getByRole("dialog", { name: /^Willkommen/ });
  await page.goto(ORIGIN);
  await popup.waitFor();
  await shot(page, "7b-willkommen");
  const join = popup.getByRole("button", { name: "Ich bin dabei" }).first();
  await join.click();
  await until("Willkommen: Zusage klappt im Popup, und es bleibt offen", async () => (await popup.getByRole("button", { name: "Du bist dabei" }).count()) === 1);
  await popup.getByRole("button", { name: "Du bist dabei" }).click();
  await until("Willkommen: Zusage lässt sich zurücknehmen", async () => (await popup.getByRole("button", { name: "Du bist dabei" }).count()) === 0);
  await popup.getByRole("link", { name: /^Jam mit .* planen$/ }).first().click();
  await page.waitForURL(/\/planen\?film=\d+/);
  await until("Willkommen: Plakat bringt den Film mit zum Planen", async () => (await page.getByRole("dialog", { name: "Wo schaut ihr?" }).count()) + (await page.getByRole("button", { name: "Anderen Film wählen" }).count()) > 0);
  await page.goto(ORIGIN);
  await page.getByRole("heading", { name: "Was zeigst du als Nächstes?" }).waitFor();
  await sleep(1000);
  check("Willkommen: kommt kein zweites Mal", (await popup.count()) === 0);
}

/** Das Karussell auf der Startseite: laufende und geplante Jams, blättern in beide Richtungen, zusagen. */
async function featured(page) {
  await welcome(page);
  const box = page.getByRole("region", { name: "Ausgewählte Jams" });
  const slides = box.locator("li");
  // Erst wenn das Blättern zur Ruhe gekommen ist, zählt der Platz.
  const at = () => slides.evaluateAll((all) => {
    const track = all[0].parentElement;
    return track.scrollLeft % track.clientWidth ? "blättert noch" : all.findIndex((s) => !s.inert);
  });
  const count = await slides.count();
  const live = await box.getByText("Zur Lobby").count();
  check("Karussell: zeigt laufende und geplante Jams", count === 8 && live > 0 && live < count, `${live} von ${count} offen`);
  await box.getByRole("button", { name: "Weiter" }).click();
  await until("Karussell: Weiter blättert", async () => (await at()) === 1 || at());
  const join = box.locator("li:not([inert])").getByRole("button", { name: "Ich bin dabei" });
  for (let i = 1; i < count && !(await join.isVisible().catch(() => false)); i++) {
    await box.getByRole("button", { name: /zeigen$/ }).nth(i).click();
    await until(`Karussell: Punkt ${i + 1} springt dorthin`, async () => (await at()) === i || at());
  }
  await join.click();
  await until("Karussell: Zusage steht danach unter „Deine Jams“", async () => (await page.getByRole("heading", { name: "Deine Jams" }).count()) === 1);
  await box.getByRole("button", { name: /zeigen$/ }).first().click();
  await until("Karussell: zurück zum ersten", async () => (await at()) === 0 || at());
  await box.getByRole("button", { name: "Zurück" }).click();
  await until("Karussell: vor dem ersten kommt das letzte", async () => (await at()) === count - 1 || at());
}

/** Testdaten anlegen, filtern und allein bei einem Demo-Host einsteigen, dessen Film schon läuft. */
async function seededEvening() {
  const solo = await browserFor("Sina");
  const { page } = solo;
  await page.goto(`${ORIGIN}/testdaten`);
  await page.getByRole("button", { name: "Testdaten anlegen" }).click();
  await page.getByText("Testdaten angelegt").waitFor({ timeout: 40_000 });
  // Die anderen Testabende laufen gleichzeitig und zählen mit.
  const found = async () => parseInt(await page.locator("p[role=status]").innerText());
  await page.goto(`${ORIGIN}/stoebern?wann=live`);
  await until("Testdaten: 14 laufende Abende", async () => (await found()) >= 14 || found());
  await until("Testdaten: Räume füllen sich", async () => {
    await page.reload();
    return (await page.locator("article").getByText(/^Live · \d+/).count()) >= 14;
  }, 20_000);
  const live = await found();
  const pick = async (filter, option) => {
    const nav = page.getByRole("navigation", { name: filter });
    await nav.locator("summary").click();
    await nav.getByRole("link", { name: option }).click();
  };
  await pick("Dienst", "Demo-Player");
  await until("Testdaten: Filter lassen sich kombinieren", async () => /wann=live.*dienst=demo/.test(page.url()) && (await found()) < live);
  const demo = await found();
  await pick("Wann", "egal wann");
  await until("Testdaten: Zeit lässt sich im Satz ändern", async () => /wann=alle/.test(page.url()) && (await found()) > demo);
  await featured(page);
  await page.goto(`${ORIGIN}/stoebern?wann=live&dienst=demo`);
  await page.locator("article h3 a").first().click();
  const open = page.getByRole("button", { name: "Film öffnen" });
  await open.waitFor();
  await sleep(2500);
  check("Testdaten: Laufender Abend führt erst in die Lobby", !filmPage(solo));
  await shot(page, "7a-laufende-lobby");
  await open.click();
  await until("Testdaten: Knopf öffnet den laufenden Film", async () => Boolean(filmPage(solo)), 15_000, true);
  const clock = async () => {
    const [h, m, s] = (await page.getByTestId("film-clock").innerText()).match(/\d+/g).map(Number);
    return h * 3600 + m * 60 + s;
  };
  await until("Testdaten: Einstieg mitten im Film auf der Stelle des Hosts", async () => {
    const off = Math.abs((await film(solo)).t - (await clock()));
    return (off < 1.6 && !(await film(solo)).paused && (await clock()) > 60) || off;
  }, 25_000);
  const lines = await page.getByRole("log").locator("> div").allInnerTexts();
  await until("Testdaten: Zuschauer schreiben im Chat", async () => (await page.getByRole("log").locator("> div").allInnerTexts()).at(-1) !== lines.at(-1), 25_000);
  await shot(page, "7-testdaten-lobby");
  await earlyStart(solo);
}

/** Vor der geplanten Zeit startet der Film erst nach einer Rückfrage. */
async function earlyStart({ page }) {
  await page.goto(`${ORIGIN}/planen?film=27205`);
  await page.getByRole("dialog", { name: "Wo schaut ihr?" }).getByRole("button", { name: "Netflix" }).click();
  const at = new Date(Date.now() + 20 * 60_000);
  const two = (n) => String(n).padStart(2, "0");
  await page.getByLabel("Datum").fill(`${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`);
  await page.getByLabel("Uhrzeit").fill(`${two(at.getHours())}:${two(at.getMinutes())}`);
  // Meist findet TeleJam den Link selbst, dann gibt es kein Feld dafür.
  const found = page.getByRole("link", { name: "Film prüfen" });
  await found.or(page.locator("#url")).first().waitFor();
  if (!(await found.count())) await page.locator("#url").fill("https://www.netflix.com/title/70131314");
  await page.getByRole("button", { name: "Jam planen", exact: true }).click();
  await inNewLobby({ page });
  const start = page.getByRole("button", { name: "Film starten" });
  const ask = page.getByRole("dialog", { name: "Schon jetzt starten?" });
  await start.click();
  await ask.waitFor();
  await shot(page, "7c-zu-frueh");
  await ask.getByRole("button", { name: "Noch warten" }).click();
  await sleep(1000);
  check("Zu früh: Warten startet nichts", await start.isVisible());
  await start.click();
  await ask.getByRole("button", { name: "Jetzt starten" }).click();
  await until("Zu früh: Nach der Rückfrage startet der Film", async () => (await start.count()) === 0);
}

/** Host und Gast kommen über das Popup in den Discord-Raum und werden durch zwei Jams geführt. */
/** Der Host holt den Gast zum Mitreden dazu und nimmt es ihm wieder. */
async function guestTalks(host, guest, room, hostId, guestId, box) {
  const ask = guest.page.getByRole("alertdialog", { name: "Anfrage zum Mitreden" });
  const invite = host.page.getByRole("button", { name: "Dino mitreden lassen" });
  check("Mitreden: Zuschauer können niemanden einladen", (await guest.page.getByRole("button", { name: /mitreden lassen/ }).count()) === 0);
  await invite.scrollIntoViewIfNeeded();
  await shot(host.page, "9-mitreden-lassen");
  await invite.click();
  await until("Mitreden: Die Anfrage kommt beim Gast an", async () => (await ask.getByText("Dora lädt dich zum Mitreden ein").count()) === 1);
  await shot(guest.page, "9a-anfrage");
  check("Mitreden: Vor dem Annehmen bleibt er stumm", !discord.rights(room, guestId).speak);
  await ask.getByRole("button", { name: "Nein danke" }).click();
  await until("Mitreden: Ablehnen geht", async () => (await ask.count()) === 0 && (await host.page.getByText("Dino möchte gerade nicht mitreden.").count()) === 1);
  await invite.click();
  await ask.getByRole("button", { name: "Mitreden", exact: true }).click();
  await until("Mitreden: Nach dem Annehmen darf er im Raum sprechen", async () => discord.rights(room, guestId).speak && !discord.rights(room, guestId).write);
  await until("Mitreden: Man hört ihn, auch wenn Discord das Recht erst beim Betreten prüft", async () => discord.audible(guestId) && discord.where(guestId) === "Discord-Abend", 12_000);
  check("Mitreden: Der Host war dabei nie weg", discord.where(hostId) === "Discord-Abend" && discord.audible(hostId));
  await until("Mitreden: Die Lobby zeigt es beiden", async () => (await box(guest).getByText("Du redest mit").count()) === 1 && (await box(host).getByText("Redet mit", { exact: true }).count()) === 1);
  await box(host).scrollIntoViewIfNeeded();
  await shot(host.page, "9b-host-mit-gast");
  await shot(guest.page, "9b2-gast-redet-mit");
  await guest.page.reload();
  await until("Mitreden: Neuladen ändert daran nichts", async () => (await box(guest).getByText("Du redest mit").count()) === 1 && discord.rights(room, guestId).speak);
  await box(host).getByRole("button", { name: "Mitreden beenden" }).click();
  await until("Mitreden: Der Host kann es beenden, der Gast ist wieder stumm und bleibt im Raum", async () => !discord.rights(room, guestId).speak && !discord.audible(guestId) && discord.where(guestId) === "Discord-Abend" && (await box(guest).getByText("Du hörst Dora").count()) === 1, 12_000);
}

async function discordEvening() {
  const [host, guest] = await Promise.all([browserFor("Dora"), browserFor("Dino")]);
  // Daran erkennt das nachgestellte Discord, wer sich anmeldet.
  for (const who of [host, guest]) await who.context.setExtraHTTPHeaders({ "x-forwarded-for": who.address });
  const popup = (who) => who.page.locator("dialog[open]");
  const shows = (who, text) => async () => (await popup(who).getByText(text).count()) === 1 || (await popup(who).innerText({ timeout: 300 }));
  const box = (who) => who.page.getByRole("region", { name: "Discord" });
  const says = (who, text) => async () => (await box(who).getByText(text).count()) === 1 || (await box(who).innerText({ timeout: 300 }));
  const gone = (who) => async () => (await popup(who).count()) === 0;
  const roomOf = async (who) => discord.where(discord.person(who.address));

  await plan(host, "inception", "Demo-Player", "Discord-Abend");
  await openLobby(host, guest);
  await until("Discord: Popup führt den Host zum ersten Schritt", shows(host, "Damit dich alle hören"));
  await shot(host.page, "8-popup-host");
  check("Discord: Mikro und Webcam von TeleJam sind weg", (await host.page.getByRole("button", { name: /Mikro|Webcam/ }).count()) === 0);
  check("Discord: Ohne verbundenen Host stört den Gast kein Popup", (await popup(guest).count()) === 0);

  await popup(host).getByRole("link", { name: "Discord verbinden" }).click();
  await until("Discord: Host ist verbunden, der nächste Schritt ist Discord öffnen", async () => (await popup(host).getByRole("link", { name: "Discord öffnen" }).count()) === 1, 15_000, true);
  await until("Discord: Jetzt kommt das Popup auch beim Gast", shows(guest, "Dora live hören"), 12_000);
  await shot(guest.page, "8a-popup-gast");
  await popup(guest).getByRole("link", { name: "Discord verbinden" }).click();
  await until("Discord: Gast ist verbunden", async () => (await popup(guest).getByRole("link", { name: "Discord öffnen" }).count()) === 1, 15_000, true);
  const [hostId, guestId] = [host, guest].map((w) => discord.person(w.address));
  check("Discord: Beide sind auf dem Server, ohne Einladungslink", discord.isMember(hostId) && discord.isMember(guestId));
  check("Discord: Die Zugangsschlüssel sind wieder ungültig", discord.openTokens() === 0 && discord.revoked() === 2);
  const foyer = discord.foyer();
  check("Discord: Der Knopf öffnet die App im Foyer", (await popup(guest).getByRole("link", { name: "Discord öffnen" }).getAttribute("href")) === `discord://-/channels/${DISCORD.guild}/${foyer.id}`);
  await shot(guest.page, "8b-popup-discord-oeffnen");
  const size = guest.page.viewportSize();
  await guest.page.setViewportSize({ width: 375, height: 720 });
  const edges = await popup(guest).boundingBox();
  check("Discord: Popup passt aufs Handy", edges.x >= 0 && edges.y >= 0 && edges.x + edges.width <= 375 && edges.y + edges.height <= 720);
  await shot(guest.page, "8b2-popup-handy");
  await guest.page.setViewportSize(size);

  const inFoyer = discord.rights(foyer, guestId);
  check("Discord: Im Foyer kann niemand sprechen, schreiben oder mitlesen", !inFoyer.speak && !inFoyer.write && !inFoyer.read && inFoyer.see);
  // Der Gast sitzt noch in einem anderen Sprachkanal des Servers.
  discord.enter(guestId, discord.foreign);
  await until("Discord: Gast ist startklar und wartet auf den Host", shows(guest, "Du bist startklar"));
  await shot(guest.page, "8c-popup-startklar");
  check("Discord: Ohne den Host gibt es noch keinen Raum", !discord.room("Discord-Abend") && (await roomOf(guest)) === "Stammtisch");

  discord.enter(hostId, foyer.id);
  await until("Discord: Mit dem Host geht der Raum auf, der Gast wird geholt", async () => (await roomOf(host)) === "Discord-Abend" && (await roomOf(guest)) === "Discord-Abend");
  await until("Discord: Popup meldet dem Gast, dass er drin ist", shows(guest, "Du bist drin"), 3000);
  await shot(guest.page, "8d-popup-drin");
  await until("Discord: Beide Popups schließen sich von selbst", async () => (await gone(host)()) && (await gone(guest)()), 6000);
  const room = discord.room("Discord-Abend");
  const [speaker, listener] = [discord.rights(room, hostId), discord.rights(room, guestId)];
  check("Discord: Nur der Host spricht, schreiben und mitlesen kann keiner", speaker.speak && !speaker.write && !speaker.read && !listener.speak && !listener.write && !listener.read);
  check("Discord: Der Raum ist für alle anderen unsichtbar", !listener.see);
  await until("Discord: Lobby zeigt, wen man hört", says(guest, "Du hörst Dora"));
  await shot(guest.page, "8e-lobby-gast");
  await shot(host.page, "8f-lobby-host");

  await guestTalks(host, guest, room, hostId, guestId, box);

  discord.enter(guestId, discord.foreign);
  await sleep(1500);
  check("Discord: Wer den Raum verlässt, wird nicht zurückgezerrt", (await roomOf(guest)) === "Stammtisch");
  check("Discord: Das Popup drängt sich dabei nicht wieder auf", await gone(guest)());
  await box(guest).getByRole("button", { name: "Ton einrichten" }).click();
  await until("Discord: Der Knopf holt das Popup zurück", shows(guest, "Dora live hören"));
  discord.enter(guestId, foyer.id);
  await until("Discord: Über das Foyer geht es wieder hinein", async () => (await roomOf(guest)) === "Discord-Abend" && (await gone(guest)()), 8000);

  await guest.page.reload();
  await until("Discord: Neuladen wirft nicht aus dem Raum", async () => (await says(guest, "Du hörst Dora")()) === true && (await roomOf(guest)) === "Discord-Abend" && (await gone(guest)()));

  await host.page.getByRole("button", { name: "Film starten" }).click();
  await until("Discord: Der Film öffnet sich bei beiden von selbst", async () => Boolean(filmPage(host) && filmPage(guest)), 8000, true);
  const line = filmPage(guest).frameLocator("iframe[title=TeleJam]").getByText("Der Host ist gerade nicht in Discord");
  await until("Discord: Neben dem Film steht kein unnötiger Hinweis", async () => (await filmPage(guest).frameLocator("iframe[title=TeleJam]").getByTestId("sync-status").count()) === 1 && (await line.count()) === 0);
  discord.enter(hostId, null);
  await until("Discord: Fliegt der Host raus, steht es neben dem Film", async () => (await line.count()) === 1);
  await sleep(800);
  await shot(filmPage(guest), "8g-film-ohne-ton");
  check("Discord: Film und Raum bleiben bestehen", Boolean(discord.room("Discord-Abend")) && (await roomOf(guest)) === "Discord-Abend");
  discord.enter(hostId, foyer.id);
  await until("Discord: Host kommt zurück, der Hinweis verschwindet", async () => (await roomOf(host)) === "Discord-Abend" && (await line.count()) === 0);

  // Auch mitten im Film, sogar bei eingeklappter Sidebar
  const side = filmPage(guest).frameLocator("iframe[title=TeleJam]");
  await side.getByRole("button", { name: "Sidebar einklappen" }).click();
  await host.page.bringToFront();
  await host.page.getByRole("button", { name: "Dino mitreden lassen" }).click();
  await until("Mitreden: Die Anfrage klappt die Sidebar neben dem Film auf", async () => (await side.getByRole("button", { name: "Sidebar einklappen" }).isVisible()) && (await side.getByRole("button", { name: "Mitreden", exact: true }).isVisible()));
  await sleep(600);
  await shot(filmPage(guest), "9c-anfrage-im-film");
  await side.getByRole("button", { name: "Mitreden", exact: true }).click();
  await until("Mitreden: Neben dem Film steht, dass man mitredet", async () => (await side.getByText("Du redest mit. Alle hören dich").count()) === 1 && discord.audible(guestId), 12_000);
  await shot(filmPage(guest), "9d-mitreden-im-film");
  await until("Mitreden: Der Host sieht neben dem Film, wer mitredet", async () => (await filmPage(host).frameLocator("iframe[title=TeleJam]").getByText("Mit dir reden Dino").count()) === 1);

  await host.page.getByRole("button", { name: "Beenden", exact: true }).click();
  await until("Discord: Nach dem Jam sind alle im Foyer und der Raum ist weg", async () => (await roomOf(guest)) === "Foyer" && (await roomOf(host)) === "Foyer" && !discord.room("Discord-Abend"));
  check("Discord: Gelöscht wurde nur der eigene Raum", discord.deleted.length === 1 && discord.deleted[0] === room.id);

  await plan(host, "inception", "Demo-Player", "Zweiter Abend");
  await openLobby(host, guest);
  await until("Discord: Der nächste Jam klappt ganz ohne Klick", async () => (await roomOf(guest)) === "Zweiter Abend" && (await roomOf(host)) === "Zweiter Abend");
  check("Discord: Und ohne Popup", (await gone(guest)()) && (await gone(host)()));

  await guest.page.goto(`${ORIGIN}/einstellungen`);
  await guest.page.getByRole("button", { name: "Discord trennen" }).click();
  await until("Discord: Trennen nimmt aus dem Raum", async () => (await roomOf(guest)) === null && (await guest.page.getByRole("link", { name: "Discord verbinden" }).count()) === 1);
  await guest.page.goto(`${ORIGIN}/discord/callback?code=1&state=falsch`);
  await until("Discord: Eine Rückkehr ohne eigene Anfrage wird abgelehnt", async () => (await guest.page.getByText("ließ sich nicht verbinden").count()) === 1);
}

try {
  for (let i = 0; i < 100 && !log.includes("läuft auf"); i++) await sleep(200);
  // Einzeln starten: npm run test:e2e -- netflix
  const evenings = { demo: demoEvening, netflix: netflixEvening, prime: primeEvening, youtube: youtubeEvening, spaeter: lateEvening, testdaten: seededEvening, discord: discordEvening };
  const results = await Promise.allSettled(chosen.filter((name) => withDiscord || name !== "discord").map((name) => evenings[name]()));
  const broken = results.filter((r) => r.status === "rejected");
  if (broken.length) throw new Error(broken.map((r) => r.reason.message).join(" | "));
  check("Keine Skriptfehler auf den Seiten", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
} catch (error) {
  failed++;
  console.error("ABBRUCH", error.message);
  await Promise.all(contexts.flatMap((c, i) => c.pages().map((p, j) => shot(p, `fehler-${i}-${j}`).catch(() => {}))));
} finally {
  await Promise.all(contexts.map((c) => c.close().catch(() => {})));
  server.kill();
  discord?.close();
  await sleep(500);
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  const serverErrors = log.split("\n").filter((l) => /error|fehlgeschlagen|Discord: .*nicht/i.test(l));
  if (serverErrors.length) console.log("Server-Meldungen:\n" + serverErrors.slice(0, 8).join("\n"));
}
if (!withDiscord && chosen.includes("discord")) {
  const args = [process.argv[1], "discord", ...(DEV ? ["--dev"] : [])];
  if (spawnSync(process.execPath, args, { stdio: "inherit" }).status !== 0) failed++;
}
console.log(failed ? `${failed} Prüfungen fehlgeschlagen` : "Alle Prüfungen bestanden");
process.exit(failed ? 1 : 0);

/**
 * Ein Filmabend mit zwei echten Firefox samt Plugin: Demo-Player, Folgen, Schlafpause des Hintergrunds, Netflix-Attrappe.
 * Vorher: npm run build:extension:firefox und npm run build -w apps/web. Start: npm run test:firefox
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { netflixPage, wav } from "./film-mocks.mjs";
import { startFirefox } from "./firefox.mjs";

const ORIGIN = "http://localhost:3000";
const work = mkdtempSync(join(tmpdir(), "telejam-firefox-"));
mkdirSync("test-results", { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, detail) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail === undefined ? "" : ` (${JSON.stringify(detail)})`}`);
};
async function until(name, probe, timeout = 12_000, critical = false) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    last = await probe().catch((e) => `Fehler: ${e.message.split("\n")[0]}`);
    if (last === true) return check(name, true);
    await sleep(200);
  }
  check(name, false, last);
  if (critical) throw new Error(`Ohne diesen Schritt geht es nicht weiter: ${name}`);
}

if (await fetch(ORIGIN).then(() => true, () => false)) throw new Error("Port 3000 ist belegt.");
const off = Object.fromEntries(["TMDB_API_KEY", "DATABASE_URL", "DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "DISCORD_BOT_TOKEN", "DISCORD_GUILD_ID", "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"].map((k) => [k, ""]));
const server = spawn(process.execPath, ["--import", "tsx", "server.ts"], {
  cwd: resolve("apps/web"),
  env: { ...process.env, ...off, NODE_ENV: "production", DEMO_PLAYER: "1", DATA_DIR: join(work, "db"), APP_URL: ORIGIN },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
for (const out of [server.stdout, server.stderr]) out.on("data", (d) => (log += d));

const all = [];
async function person(name, port) {
  const fox = await startFirefox({ profile: join(work, name), port, extension: resolve("apps/extension/.output/firefox-mv2") });
  all.push(fox);
  const tab = (await fox.tabs())[0].context;
  await fox.goto(tab, `${ORIGIN}/login`);
  const body = { name, username: name, email: `${name}@example.test`, password: crypto.randomUUID(), terms: true };
  const status = await fox.evaluate(tab, `fetch("/api/auth/sign-up/email",{method:"POST",headers:{"content-type":"application/json"},body:${JSON.stringify(JSON.stringify(body))}}).then(r=>r.status)`);
  if (status !== 200) throw new Error(`Registrierung: ${status}`);
  return { fox, tab, run: (code) => fox.evaluate(tab, code) };
}
const press = (who, text) => who.run(`(()=>{const b=[...document.querySelectorAll("button,a")].find(b=>new RegExp(${JSON.stringify(text)},"i").test(b.innerText||b.ariaLabel||""));b?.click();return Boolean(b)})()`);
const fill = (who, selector, value) => who.run(`(()=>{const i=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,${JSON.stringify(value)});i.dispatchEvent(new Event("input",{bubbles:true}));return true})()`);
const has = (who, text) => who.run(`document.body.innerText.includes(${JSON.stringify(text)})`);
const FILM = /\/demo\/watch\/|netflix\.com/;
const onFilm = async (who, code) => who.fox.evaluate((await who.fox.find(FILM)).context, code);
const film = (who) => onFilm(who, `(()=>{const v=document.querySelector("video");return{t:v.currentTime,paused:v.paused}})()`);
const drift = async (a, b) => Math.abs((await Promise.all([film(a), film(b)])).reduce((x, y) => x.t - y.t));
/** Die Sidebar gehört dem Plugin. Ihr Text kommt aus dem eingebetteten Fenster. */
async function sidebar(who) {
  const tab = await who.fox.find(FILM);
  const frame = tab.children?.find((c) => c.url.startsWith("moz-extension:"));
  return frame ? who.fox.evaluate(frame.context, "document.body.innerText") : "keine Sidebar";
}

async function plan(host, title, provider, url) {
  await host.fox.goto(host.tab, `${ORIGIN}/planen`);
  await until("Seite zum Planen ist bereit", async () => (await host.run(`Boolean(document.querySelector("input[placeholder*='Titel suchen']"))`)) || (await host.run("location.href")), 12_000, true);
  await sleep(1000);
  if (provider === "Demo-Player") await host.run(`document.querySelector("img[alt='Demo-Player'],[role=img][aria-label='Demo-Player']").closest("label").click()`);
  await fill(host, "input[placeholder*='Titel suchen']", "inception");
  await until("Film gefunden", () => press(host, "^Inception"), 15_000, true);
  await until("Dienst gewählt", () => host.run(`(()=>{const b=[...document.querySelectorAll("dialog button,[role=dialog] button")].find(b=>b.innerText.includes(${JSON.stringify(provider)})||b.querySelector("[aria-label='${provider}'],[alt='${provider}']"));b?.click();return Boolean(b)})()`), 15_000, true);
  await sleep(1500);
  await host.run(`[...document.querySelectorAll("label")].find(l=>l.innerText.trim()==="Sofort").click()`);
  if (url) await until("Link steht da", () => host.run(`document.querySelector("#url")?.value===${JSON.stringify(url)}`), 15_000);
  await until("Lobby anlegen", () => press(host, "^Lobby öffnen"), 5000, true);
  await until(`${title}: Lobby ist offen`, async () => /\/s\//.test(await host.run("location.pathname")), 15_000, true);
  await sleep(800);
  await press(host, "^Schließen");
}
async function gather(host, guest) {
  await guest.fox.goto(guest.tab, await host.run("location.href"));
  await until("Beide sind mit Plugin in der Lobby", () => has(guest, "2 mit Plugin"), 15_000, true);
}
async function start(host, guest) {
  await press(host, "^Film starten");
  await until("Film-Tab öffnet sich bei beiden", async () => Boolean((await host.fox.find(FILM)) && (await guest.fox.find(FILM))), 12_000, true);
}

try {
  for (let i = 0; i < 100 && !log.includes("läuft auf"); i++) await sleep(200);
  const [host, guest] = await Promise.all([person("Hilde", 9333), person("Gustav", 9334)]);
  check("Plugin läuft in beiden Firefox, beide angemeldet", true);
  if (!process.argv.includes("netflix")) {
    await plan(host, "Demo", "Demo-Player");
    await gather(host, guest);
    await start(host, guest);
    await until("Countdown läuft", async () => Number(await onFilm(guest, `document.querySelector("flickmates-overlay")?.dataset.count`)) > 0);
    for (const who of [host, guest]) await who.fox.click((await who.fox.find(FILM)).context, 300, 300);
    await until("Film läuft bei beiden", async () => !(await film(host)).paused && !(await film(guest)).paused, 25_000, true);
    await until("Gleichstand unter 0,35 s", async () => { const d = await drift(host, guest); return d < 0.35 || d; }, 25_000);
    await until("Sidebar meldet Synchron", async () => { const t = await sidebar(guest); return t.includes("Synchron") || t.slice(0, 200); });
    await guest.fox.shot((await guest.fox.find(FILM)).context, "test-results/firefox-film.png");
    await onFilm(host, `document.querySelector("video").pause()`);
    await until("Host pausiert, Gast auch", async () => (await film(guest)).paused, 4000);
    await sleep(800);
    await onFilm(host, `document.querySelector("video").play().then(()=>true)`);
    await until("Host spielt weiter, Gast auch", async () => !(await film(guest)).paused, 4000);
    // Firefox legt den Hintergrund nach 30 Sekunden Ruhe schlafen. Danach muss der Host immer noch führen.
    await sleep(40_000);
    await until("Nach 40 Sekunden noch synchron", async () => { const d = await drift(host, guest); return (d < 0.35 && (await sidebar(guest)).includes("Synchron")) || d; }, 8000);
    await onFilm(host, `(document.querySelector("video").currentTime += 60, true)`);
    const from = (await film(guest)).t;
    await until("Host spult danach, Gast springt mit", async () => (await film(guest)).t > from + 45, 6000);
    await press(host, "^Beenden");
    await until("Ende kommt beim Gast an", () => has(guest, "Abspann"));
  } else {
    for (const who of [host, guest]) {
      await who.fox.send("session.subscribe", { events: ["network.beforeRequestSent"] });
      await who.fox.send("network.addIntercept", { phases: ["beforeRequestSent"], urlPatterns: [{ type: "pattern", protocol: "https", hostname: "www.netflix.com" }] });
      who.fox.on((method, { isBlocked, request }) => {
        if (method !== "network.beforeRequestSent" || !isBlocked) return;
        const sound = request.url.endsWith("/mock.wav");
        const headers = Object.entries(sound ? { "content-type": "audio/wav" } : { "content-type": "text/html", ...netflixPage.headers }).map(([name, value]) => ({ name, value: { type: "string", value } }));
        const body = { type: "base64", value: (sound ? wav : Buffer.from(netflixPage.html)).toString("base64") };
        void who.fox.send("network.provideResponse", { request: request.request, statusCode: 200, reasonPhrase: "OK", headers, body }).catch(() => {});
      });
    }
    await plan(host, "Netflix", "Netflix", "https://www.netflix.com/watch/70131314");
    await gather(host, guest);
    await start(host, guest);
    await until("Netflix: Countdown läuft", async () => Number(await onFilm(guest, `document.querySelector("flickmates-overlay")?.dataset.count`)) > 0);
    for (const who of [host, guest]) await who.fox.click((await who.fox.find(FILM)).context, 300, 300);
    await until("Netflix: Film läuft bei beiden", async () => !(await film(host)).paused && !(await film(guest)).paused, 25_000, true);
    await onFilm(host, "(window.mock.userSeek(300), true)");
    await until("Netflix: Gast springt über die Schnittstelle mit", async () => (await film(guest)).t > 295, 8000);
    await until("Netflix: Gleichstand", async () => { const d = await drift(host, guest); return d < 0.35 || d; }, 25_000);
    await until("Netflix: Sidebar lädt trotz strenger Seitenregeln", async () => { const t = await sidebar(guest); return t.includes("Synchron") || t.slice(0, 200); });
    check("Netflix: nie an der Schnittstelle vorbei gesprungen", !(await onFilm(guest, "window.mock.crashed")));
    await guest.fox.shot((await guest.fox.find(FILM)).context, "test-results/firefox-netflix.png");
  }
} catch (error) {
  failed++;
  console.error("ABBRUCH", error.message);
  await Promise.all(all.map(async (fox, i) => Promise.all((await fox.tabs()).map((t, j) => fox.shot(t.context, `test-results/firefox-fehler-${i}-${j}.png`).catch(() => {})))));
} finally {
  await Promise.all(all.map((fox) => fox.close()));
  server.kill();
  await sleep(1500);
  rmSync(work, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
}
console.log(failed ? `${failed} Prüfungen fehlgeschlagen` : "Alle Prüfungen bestanden");
process.exit(failed ? 1 : 0);

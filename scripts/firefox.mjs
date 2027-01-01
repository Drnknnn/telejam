import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import WebSocket from "ws"; // Das eingebaute schickt einen Origin mit, den Firefox ablehnt.

const PLACES = [
  process.env.FIREFOX_PATH,
  "C:/Program Files/Mozilla Firefox/firefox.exe",
  "/Applications/Firefox.app/Contents/MacOS/firefox",
  "/usr/bin/firefox",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Steuert ein installiertes Firefox samt Plugin über WebDriver BiDi, denn Playwright lädt dort keine Plugins. */
export async function startFirefox({ profile, port, extension }) {
  const exe = PLACES.find((p) => p && existsSync(p));
  if (!exe) throw new Error("Kein Firefox gefunden. Pfad über FIREFOX_PATH angeben.");
  mkdirSync(profile, { recursive: true });
  const prefs = { "media.volume_scale": "0.0", "datareporting.policy.dataSubmissionEnabled": false, "browser.shell.checkDefaultBrowser": false, "app.update.disabledForTesting": true };
  writeFileSync(`${profile}/user.js`, Object.entries(prefs).map(([k, v]) => `user_pref("${k}", ${JSON.stringify(v)});`).join("\n"));
  const child = spawn(exe, ["-no-remote", "-headless", "-profile", profile, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });

  let socket;
  for (let i = 0; i < 60 && !socket; i++) {
    socket = await new Promise((done) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/session`);
      ws.onopen = () => done(ws);
      ws.onerror = () => done(null);
    });
    if (!socket) await sleep(300);
  }
  if (!socket) throw new Error("Firefox antwortet nicht");
  const open = new Map();
  const listeners = [];
  let id = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === "event") return listeners.forEach((l) => l(message.method, message.params));
    const call = open.get(message.id);
    open.delete(message.id);
    if (message.type === "error") call?.reject(new Error(`${message.error}: ${message.message}`));
    else call?.resolve(message.result);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      open.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  await send("session.new", { capabilities: { alwaysMatch: { unhandledPromptBehavior: { default: "accept" } } } });
  await send("webExtension.install", { extensionData: { type: "path", path: extension } });

  const tabs = async () => (await send("browsingContext.getTree")).contexts;
  return {
    send,
    tabs,
    on: (listener) => listeners.push(listener),
    /** Erster Tab, dessen Adresse passt */
    find: async (pattern) => (await tabs()).find((t) => pattern.test(t.url)) ?? null,
    goto: (context, url) => send("browsingContext.navigate", { context, url, wait: "interactive" }),
    evaluate: async (context, expression) => {
      const answer = await send("script.evaluate", { expression: `(async () => JSON.stringify(await (${expression})))()`, target: { context }, awaitPromise: true });
      if (answer.type === "exception") throw new Error(answer.exceptionDetails.text);
      return answer.result.value === undefined ? undefined : JSON.parse(answer.result.value);
    },
    /** Echter Klick, den der Browser als Erlaubnis für Ton gelten lässt */
    click: (context, x, y) =>
      send("input.performActions", {
        context,
        actions: [{ type: "pointer", id: "maus", actions: [{ type: "pointerMove", x, y }, { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }] }],
      }),
    shot: async (context, file) => writeFileSync(file, Buffer.from((await send("browsingContext.captureScreenshot", { context })).data, "base64")),
    close: async () => {
      await Promise.race([send("browser.close").catch(() => {}), sleep(3000)]);
      child.kill();
    },
  };
}

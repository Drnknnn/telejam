/** Adresse der Webseite. Für den Livebetrieb beim Bauen setzen: WXT_APP_URL=https://… */
const configured =
  (typeof process !== "undefined" ? process.env.WXT_APP_URL : undefined) ?? import.meta.env?.WXT_APP_URL;

export const APP_ORIGIN = new URL(configured || "http://localhost:3000").origin;
/** Muster für alle Seiten von TeleJam. Firefox kennt darin keine Ports, das betrifft nur localhost. */
export const appPages = (browser: string, path = "/*") =>
  `${browser === "firefox" ? APP_ORIGIN.replace(/:\d+$/, "") : APP_ORIGIN}${path}`;
export const WS_URL = `${APP_ORIGIN.replace(/^http/, "ws")}/ws`;

export const NETFLIX = ["https://www.netflix.com/*"];
export const PRIME = [
  "https://www.primevideo.com/*",
  "https://www.amazon.de/*",
  "https://www.amazon.com/*",
  "https://www.amazon.co.uk/*",
  "https://www.amazon.co.jp/*",
];
export const DEMO = [appPages(import.meta.env?.BROWSER, "/demo/*")];
/** Nur für Videos, die YouTube nicht in der Lobby abspielen lässt. */
export const YOUTUBE = ["https://www.youtube.com/*"];
export const FILM_SITES = [...NETFLIX, ...PRIME, ...YOUTUBE];

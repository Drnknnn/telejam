import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const { platform, env } = process;
const ROOT =
  platform === "win32"
    ? join(env.LOCALAPPDATA ?? "", "ms-playwright")
    : join(homedir(), platform === "darwin" ? "Library/Caches/ms-playwright" : ".cache/ms-playwright");
const TESTING = "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const PROGRAMS = [
  "chrome-win64/chrome.exe",
  "chrome-win/chrome.exe",
  `chrome-mac-arm64/${TESTING}`,
  `chrome-mac-x64/${TESTING}`,
  "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
  "chrome-linux64/chrome",
  "chrome-linux/chrome",
];

/** Neuestes von Playwright installiertes Chromium. Normales Chrome lädt keine Plugins per Startparameter. */
export function chromiumPath() {
  if (env.CHROMIUM_PATH) return env.CHROMIUM_PATH;
  const versions = existsSync(ROOT) ? readdirSync(ROOT).filter((d) => /^chromium-\d+$/.test(d)) : [];
  versions.sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
  for (const v of versions)
    for (const program of PROGRAMS) {
      const exe = join(ROOT, v, program);
      if (existsSync(exe)) return exe;
    }
  throw new Error("Kein Chromium gefunden. Installieren mit: npx playwright-core install chromium");
}

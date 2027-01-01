import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { chromiumPath } from "./chromium.mjs";
const svg = readFileSync(process.argv[2], "utf8");
const b = await chromium.launch({ executablePath: chromiumPath() });
for (const s of [16, 32, 48, 128]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>*{margin:0}svg{width:${s}px;height:${s}px;display:block}</style>${svg}`);
  await p.screenshot({ path: `${process.argv[3]}/${s}.png`, omitBackground: true });
}
await b.close();

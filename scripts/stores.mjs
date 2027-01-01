/** Packt alles für die Plugin-Stores nach store/pakete: Chrome, Firefox und den Quellcode, den Mozilla zum Nachbauen verlangt. */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";

const OUT = "store/pakete";
const run = (command, args, env) => execFileSync(command, args, { stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...env } });
if (execFileSync("git", ["status", "--porcelain", "apps/extension", "packages", "package-lock.json"]).length)
  console.warn("Hinweis: Nicht committete Änderungen am Plugin fehlen im Quellcode-Paket. Mozilla lehnt es dann ab.");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
run("npm", ["run", "zip", "-w", "apps/extension"], { WXT_APP_URL: "https://telejam.tv" });
for (const browser of ["chrome", "firefox"]) copyFileSync(`apps/extension/.output/telejam-${browser}.zip`, `${OUT}/telejam-${browser}.zip`);
run("git", ["archive", "--format=zip", `--output=${OUT}/telejam-firefox-quellcode.zip`, "HEAD", ".gitignore", "package.json", "package-lock.json", "tsconfig.base.json", "LICENSE", "README.md", "scripts/stores.mjs", "store/BAUEN.md", "apps/extension", "packages", "apps/web/package.json"]);
console.log(`Fertig: ${OUT}`);

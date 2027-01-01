import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { sessionStatus } from "../apps/web/src/lib/status";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { createHostWatch } from "../apps/web/src/server/host-watch";
import { user, watchSessions } from "../apps/web/src/server/schema";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
const MINUTE = 60_000;
const START = Date.UTC(2030, 0, 1, 20);
let time: number;
let present: boolean;
let ended: string[];
const hub = { hostHere: async () => present, viewers: async () => 2, end: async (id: string) => void ended.push(id) };
const row = async () => (await getDb().select().from(watchSessions).where(eq(watchSessions.id, "jam")))[0]!;

beforeAll(async () => {
  Object.assign(process.env, { DATABASE_URL: "", DATA_DIR: join(dir, "db") });
  process.chdir(join(root, "apps/web"));
  await migrateDb();
  await getDb().insert(user).values({ id: "host", name: "host", username: "host" });
}, 30_000);
afterAll(() => {
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  [time, present, ended] = [START, false, []];
  await getDb().delete(watchSessions);
  await getDb().insert(watchSessions).values({ id: "jam", hostId: "host", provider: "demo", title: "Jam", startsAt: new Date(START) });
});

it("lässt einen Jam 30 Minuten nach der Startzeit verfallen, wenn der Host nicht kommt", async () => {
  const check = createHostWatch(hub, () => time);
  time = START + 29 * MINUTE;
  await check();
  expect([ended, sessionStatus(await row(), time)]).toEqual([[], "open"]);
  time = START + 31 * MINUTE;
  await check();
  expect([ended, sessionStatus(await row(), time)]).toEqual([["jam"], "ended"]);
});

it("lässt dem Host Zeit, solange er in der Lobby ist", async () => {
  const check = createHostWatch(hub, () => time);
  present = true;
  time = START + 50 * MINUTE;
  await check();
  expect([ended, sessionStatus(await row(), time)]).toEqual([[], "open"]);
  present = false;
  time += 31 * MINUTE;
  await check();
  expect(ended).toEqual(["jam"]);
});

it("beendet einen laufenden Jam, wenn der Host 15 Minuten am Stück fehlt", async () => {
  await getDb().update(watchSessions).set({ startedAt: new Date(START) });
  const check = createHostWatch(hub, () => time);
  const at = async (minutes: number, here: boolean) => {
    [time, present] = [START + minutes * MINUTE, here];
    await check();
  };
  await at(60, true);
  await at(61, false);
  await at(75, false);
  await at(75.5, true); // kurz zurück, die Zeit zählt von vorn
  await at(76, false);
  await at(90, false);
  expect(ended).toEqual([]);
  await at(91, false);
  expect(ended).toEqual(["jam"]);
});

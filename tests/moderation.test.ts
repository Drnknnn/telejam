import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { channelOverview, loadChannel, saveModeration, userCard } from "../apps/web/src/server/moderation";
import { films, follows, messages, user, watchSessions } from "../apps/web/src/server/schema";
import { dbStore } from "../apps/web/src/server/store";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
const by = { hostId: "host", byId: "mod" };

beforeAll(async () => {
  process.env.DATABASE_URL = "";
  process.env.DATA_DIR = join(dir, "db");
  process.chdir(join(root, "apps/web")); // Dort liegen die Migrationen.
  await migrateDb();
  const db = getDb();
  await db.insert(user).values(["host", "mod", "gast"].map((id) => ({ id, name: id, username: id, email: `${id}@example.test` })));
  const [film] = await db.insert(films).values({ title: "Testfilm" }).returning();
  const base = { hostId: "host", filmId: film!.id, provider: "netflix" as const, startsAt: new Date() };
  await db.insert(watchSessions).values([
    { ...base, id: "jetzt", title: "Jetzt" },
    { ...base, id: "geheim", title: "Geheim", isPrivate: true },
    { ...base, id: "alt", title: "Alt", endedAt: new Date() },
  ]);
  await db.insert(messages).values(
    ["jetzt", "geheim", "alt"].map((sessionId) => ({ id: `m-${sessionId}`, sessionId, userId: "gast", text: `in ${sessionId}` })),
  );
  await db.insert(follows).values({ followerId: "gast", hostId: "host" });
}, 30_000);

afterAll(() => {
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});

it("gibt Mods und Sperren an jede neue Session des Kanals weiter", async () => {
  await saveModeration({ hostId: "host", byId: "host", action: "mod", userId: "mod" });
  await saveModeration({ ...by, action: "ban", userId: "gast", minutes: null, until: null, reason: "Spam" });
  const seed = await dbStore.load("geheim");
  expect(seed).toMatchObject({ mods: ["mod"], bans: [{ userId: "gast", until: null, reason: "Spam" }], messages: [] });
});

it("zeigt Mods gelöschte Nachrichten, aber keine aus anderen privaten Sessions", async () => {
  const card = await userCard("host", "jetzt", "gast", true);
  expect(card?.follows).toBe(true);
  expect(card?.followsSince).toBeTypeOf("number");
  expect(card?.history).toMatchObject({ ban: { until: null, by: "mod", reason: "Spam" }, messages: 2, bans: 1 });
  expect(card?.history?.recent.map((m) => [m.id, m.deleted]).sort()).toEqual([["m-alt", false], ["m-jetzt", true]]);
  expect((await userCard("host", "jetzt", "gast", false))?.history).toBeNull();
});

it("vergisst abgelaufene Sperren und führt den Verlauf", async () => {
  await saveModeration({ ...by, action: "ban", userId: "gast", minutes: 10, until: Date.now() - 1000, reason: null });
  expect((await loadChannel("host")).bans).toEqual([]);
  const { bans, log, mods } = await channelOverview("host");
  expect(bans).toEqual([]);
  expect(mods.map((m) => m.id)).toEqual(["mod"]);
  expect(log.map((l) => [l.action, l.by, l.name])).toEqual([["ban", "mod", "gast"], ["ban", "mod", "gast"], ["mod", "host", "mod"]]);
});

it("macht aus Gesperrten wieder Freie, sobald sie Mod werden", async () => {
  await saveModeration({ ...by, action: "ban", userId: "gast", minutes: null, until: null, reason: null });
  await saveModeration({ hostId: "host", byId: "host", action: "mod", userId: "gast" });
  const channel = await loadChannel("host");
  expect(channel.bans).toEqual([]);
  expect(channel.mods.sort()).toEqual(["gast", "mod"]);
  await saveModeration({ ...by, action: "modes", modes: { slow: 30, followersOnly: true, delay: 90 } });
  expect((await loadChannel("host")).modes).toEqual({ slow: 30, followersOnly: true, delay: 90 });
});

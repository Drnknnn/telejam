import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { isBlocked } from "../apps/web/src/lib/roles";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { RoomHub } from "../apps/web/src/server/rooms";
import { channelBans, messages, staffLog, user, watchSessions } from "../apps/web/src/server/schema";
import { accountOverview, appointAdmins, blockUser, endSession, setRole, unblockUser, usersOverview } from "../apps/web/src/server/staff";
import { dbStore, setHub } from "../apps/web/src/server/store";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
const get = async (id: string) => (await getDb().select().from(user).where(eq(user.id, id)))[0]!;

beforeAll(async () => {
  Object.assign(process.env, { DATABASE_URL: "", DATA_DIR: join(dir, "db"), ADMIN_USERS: "@Chefin" });
  process.chdir(join(root, "apps/web"));
  await migrateDb();
}, 30_000);
afterAll(() => {
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  const db = getDb();
  setHub(new RoomHub(dbStore));
  await db.delete(staffLog);
  await db.delete(user);
  await db.insert(user).values([
    { id: "chefin", name: "Chefin", username: "chefin" },
    { id: "zweite", name: "Zweite", username: "zweite", role: "admin" },
    { id: "moni", name: "Moni", username: "moni", role: "moderator" },
    { id: "mia", name: "Mia", username: "mia" },
    { id: "rudi", name: "Rudi", username: "rudi" },
  ]);
  await db.insert(watchSessions).values([
    { id: "offen", hostId: "rudi", provider: "youtube", title: "Rudis Jam", startsAt: new Date() },
    { id: "alt", hostId: "mia", provider: "youtube", title: "Gestern", startsAt: new Date(Date.now() - 86_400_000), endedAt: new Date() },
    { id: "neu", hostId: "mia", provider: "youtube", title: "Heute", startsAt: new Date() },
  ]);
});

it("macht aus ADMIN_USERS Admins, auch nachträglich", async () => {
  await appointAdmins();
  expect([(await get("chefin")).role, (await get("mia")).role]).toEqual(["admin", null]);
  expect(await setRole(await get("zweite"), "chefin", null)).toMatch(/fest eingetragen/);
});

it("lässt nur Admins Rollen vergeben, aber nicht die eigene", async () => {
  const [chefin, moni] = [await get("zweite"), await get("moni")];
  expect(await setRole(moni, "mia", "moderator")).toMatch(/nur Admins/);
  expect(await setRole(chefin, "zweite", null)).toMatch(/eigene Rolle/);
  await getDb().insert(channelBans).values({ hostId: "rudi", userId: "mia" });
  expect(await setRole(chefin, "mia", "moderator")).toBeNull();
  expect((await get("mia")).role).toBe("moderator");
  expect(await getDb().select().from(channelBans)).toEqual([]);
  expect((await accountOverview("mia"))!.log[0]).toMatchObject({ detail: "zum Moderator gemacht", by: "Zweite" });
});

it("sperrt auf Zeit: offene Jams enden, alte Chats bleiben", async () => {
  await getDb().insert(messages).values([
    { id: "m-alt", sessionId: "alt", userId: "rudi", text: "gestern" },
    { id: "m-neu", sessionId: "neu", userId: "rudi", text: "heute" },
  ]);
  expect(await blockUser(await get("moni"), "rudi", "", 7)).toMatch(/begründe/);
  expect(await blockUser(await get("moni"), "rudi", "Spam", 7)).toBeNull();
  const rudi = await get("rudi");
  expect([isBlocked(rudi), isBlocked(rudi, Date.now() + 8 * 86_400_000)]).toEqual([true, false]);
  expect((await getDb().select().from(watchSessions).where(eq(watchSessions.id, "offen")))[0]!.endedAt).not.toBeNull();
  expect((await getDb().select().from(messages)).filter((m) => m.deletedAt).map((m) => m.id)).toEqual(["m-neu"]);
  expect((await usersOverview("")).banned.map((b) => b.id)).toEqual(["rudi"]);
  await unblockUser(await get("moni"), "rudi");
  expect(isBlocked(await get("rudi"))).toBe(false);
});

it("schützt das Team vor Moderatoren und entzieht Gesperrten die Rolle", async () => {
  const moni = await get("moni");
  for (const id of ["zweite", "moni"]) expect(await blockUser(moni, id, "Test", 0)).toMatch(/darfst du nicht/);
  expect(await blockUser(await get("mia"), "rudi", "Test", 0)).toMatch(/darfst du nicht/);
  expect(await blockUser(await get("zweite"), "moni", "Test", 0)).toBeNull();
  expect(await get("moni")).toMatchObject({ role: null, blockedUntil: null });
});

it("beendet fremde Jams mit Grund", async () => {
  const moni = await get("moni");
  expect(await endSession(moni, "offen", "")).toMatch(/Grund/);
  expect(await endSession(moni, "offen", "Illegaler Link")).toBeNull();
  expect(await endSession(moni, "offen", "Noch einmal")).toMatch(/schon zu Ende/);
});

it("findet Konten, zeigt aber keine Räume des Dauerkinos", async () => {
  await getDb().insert(user).values({ id: "dauerkino-action", name: "Dauerkino Action", username: "dauerkino.action" });
  expect((await usersOverview("RUD")).found!.map((u) => u.id)).toEqual(["rudi"]);
  expect((await usersOverview("dauerkino")).found).toEqual([]);
  expect(await accountOverview("dauerkino.action")).toBeNull();
});

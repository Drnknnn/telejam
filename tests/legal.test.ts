import { eq } from "drizzle-orm";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getAuth } from "../apps/web/src/server/auth";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { cleanUp, createReport, decideReport, decisionsAbout, findTarget, ownReports, parseTarget } from "../apps/web/src/server/reports";
import { unblockUser, type Account } from "../apps/web/src/server/staff";
import { RoomHub } from "../apps/web/src/server/rooms";
import { films, messages, reports, session, user, watchSessions } from "../apps/web/src/server/schema";
import { dbStore, setHub } from "../apps/web/src/server/store";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
const ORIGIN = "http://localhost:3000";
const PASSWORD = "nur-ein-test-123";
let hub: RoomHub;
let film: number;
let cookie = "";

async function call(path: string, body: object) {
  const response = await getAuth().handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, cookie },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, cookie: response.headers.get("set-cookie")?.split(";")[0] ?? "", body: await response.json() };
}
const signUp = (name: string, terms?: unknown) =>
  call("/sign-up/email", { name, username: name, email: `${name}@example.test`, password: PASSWORD, terms });
const signIn = (name: string) => call("/sign-in/username", { username: name, password: PASSWORD });
const idOf = async (name: string) => (await getDb().select().from(user).where(eq(user.username, name)))[0]?.id;

async function open(id: string, hostId: string) {
  await getDb().insert(watchSessions).values({ id, hostId, filmId: film, provider: "netflix", startsAt: new Date(), title: id });
  return (await hub.open(id))!;
}
function sit(room: Awaited<ReturnType<typeof open>>, id: string) {
  const seat = { closed: false, types: [] as string[] };
  room.join({
    id: `c-${id}-${room.sessionId}`,
    client: "web",
    user: { id, name: id, username: id, color: "#fff", image: null },
    send: (m) => void seat.types.push(m.type),
    close: () => void (seat.closed = true),
  });
  return seat;
}

let chefin: Account;
beforeAll(async () => {
  Object.assign(process.env, { DATABASE_URL: "", DATA_DIR: join(dir, "db"), APP_URL: ORIGIN, AUTH_SECRET: "nur-fuer-tests-0000000000000000000" });
  process.chdir(join(root, "apps/web")); // Dort liegen die Migrationen.
  await migrateDb();
  setHub((hub = new RoomHub(dbStore)));
  chefin = (await getDb().insert(user).values({ id: "chefin", name: "Chefin", username: "chefin", role: "admin" }).returning())[0]!;
  film = (await getDb().insert(films).values({ title: "Testfilm" }).returning())[0]!.id;
}, 30_000);

afterAll(() => {
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});

describe("Konto", () => {
  it("entsteht nur mit Zustimmung und merkt sich den Zeitpunkt", async () => {
    for (const terms of [undefined, false, "on"]) expect((await signUp("mia", terms)).body.code).toBe("TERMS_REQUIRED");
    expect(await idOf("mia")).toBeUndefined();
    expect((await signUp("mia", true)).status).toBe(200);
    const [mia] = await getDb().select().from(user).where(eq(user.username, "mia"));
    expect(mia?.termsAcceptedAt).toBeInstanceOf(Date);
  });

  it("verschwindet beim Löschen samt Sessions, Nachrichten und Verbindungen", async () => {
    await signUp("tom", true);
    const [tom, mia] = [(await idOf("tom"))!, (await idOf("mia"))!];
    const [own, foreign] = [await open("von-tom", tom), await open("von-mia", mia)];
    const [guest, tomAtMia, miaHome] = [sit(own, mia), sit(foreign, tom), sit(foreign, mia)];
    await getDb().insert(messages).values({ id: "m1", sessionId: "von-mia", userId: tom, text: "Hallo" });

    cookie = (await signIn("tom")).cookie;
    expect((await call("/delete-user", { password: "falsch-falsch" })).status).toBe(400);
    expect((await call("/delete-user", {})).status).toBe(400);
    expect(await idOf("tom")).toBe(tom);
    expect((await call("/delete-user", { password: PASSWORD })).status).toBe(200);
    cookie = "";

    expect(await idOf("tom")).toBeUndefined();
    expect((await getDb().select().from(watchSessions)).map((s) => s.id)).toEqual(["von-mia"]);
    expect(await getDb().select().from(messages)).toEqual([]);
    expect(guest.types).toContain("ended");
    expect(tomAtMia.closed).toBe(true);
    expect(miaHome.closed).toBe(false);
  });
});

describe("Meldungen", () => {
  const detail = "Beleidigt andere im Chat";

  it("verstehen Links und Nutzernamen", () => {
    expect(parseTarget("https://flickmates.example/s/aa6991e35128?x=1")).toEqual({ sessionId: "aa6991e35128" });
    expect(parseTarget("http://localhost:3000/u/demo.kalle")).toEqual({ username: "demo.kalle" });
    expect(parseTarget(" @Mia ")).toEqual({ username: "Mia" });
    expect(parseTarget("keine Ahnung wer")).toEqual({});
  });

  it("halten den Inhalt fest und führen zu einer begründeten Sperre", async () => {
    await signUp("rudi", true);
    const [rudi, mia] = [(await idOf("rudi"))!, (await idOf("mia"))!];
    await getDb().insert(messages).values({ id: "m2", sessionId: "von-mia", userId: rudi, text: "Du Idiot" });
    const target = (await findTarget({ username: "Rudi", sessionId: "von-mia" }))!;
    expect(await createReport(target, { reporterId: mia, email: null, category: "hass", detail })).toBeNull();
    const [report] = await getDb().select().from(reports);
    expect(report).toMatchObject({ kind: "user", subject: "@rudi", decision: null });
    expect(report!.evidence).toContain("Du Idiot");

    const seat = sit((await hub.open("von-mia"))!, rudi);
    expect(await decideReport(chefin, report!.id, "session", "Falsche Art")).toMatch(/nicht mehr/);
    expect(await decideReport(chefin, report!.id, "block", null)).toMatch(/begründe/);
    expect(await decideReport(chefin, report!.id, "block", "Beleidigungen")).toBeNull();
    expect(await decideReport(chefin, report!.id, "none", null)).toMatch(/erledigt/);
    expect(seat.closed).toBe(true);
    const refused = await signIn("rudi");
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ code: "ACCOUNT_BLOCKED", message: expect.stringContaining("Beleidigungen") });
    expect(await getDb().select().from(session).where(eq(session.userId, rudi))).toEqual([]);
    expect((await ownReports(mia))[0]).toMatchObject({ decision: "block", note: "Beleidigungen" });
    expect(await decisionsAbout(rudi)).toHaveLength(1);

    await unblockUser(chefin, rudi);
    expect((await signIn("rudi")).status).toBe(200);
  });

  it("entfernen Sessions und behalten den Vorgang", async () => {
    const mia = (await idOf("mia"))!;
    const seat = sit((await hub.open("von-mia"))!, mia);
    await createReport((await findTarget({ sessionId: "von-mia" }))!, { reporterId: null, email: "gast@example.test", category: "urheber", detail });
    const [report] = await getDb().select().from(reports).where(eq(reports.kind, "session"));
    expect(await decideReport(chefin, report!.id, "session", "Illegale Kopie")).toBeNull();
    expect(seat.types).toContain("ended");
    expect(await getDb().select().from(watchSessions)).toEqual([]);
    expect(await decisionsAbout(mia)).toMatchObject([{ subject: "Jam „von-mia“", note: "Illegale Kopie" }]);
  });

  it("bremsen Massenmeldungen und verschwinden nach sechs Monaten", async () => {
    const mia = (await idOf("mia"))!;
    const target = (await findTarget({ username: "rudi" }))!;
    const send = () => createReport(target, { reporterId: mia, email: null, category: "spam", detail });
    for (let i = 0; i < 19; i++) expect(await send()).toBeNull();
    expect(await send()).toMatch(/zu viele/);
    await getDb().update(reports).set({ closedAt: new Date(Date.now() - 181 * 86_400_000) }).where(eq(reports.kind, "session"));
    await cleanUp();
    expect((await getDb().select().from(reports)).every((r) => r.kind === "user")).toBe(true);
    expect(await getDb().select().from(reports)).toHaveLength(20);
  });
});

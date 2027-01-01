import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { GET } from "../apps/web/src/app/avatar/[id]/route";
import { getAuth } from "../apps/web/src/server/auth";
import { fullImageUrl, saveAvatar } from "../apps/web/src/server/avatars";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { avatars, user } from "../apps/web/src/server/schema";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
const ORIGIN = "https://flickmates.test";
const picture = (text: string, type = "image/webp") => `data:${type};base64,${Buffer.from(text).toString("base64")}`;
const imageOf = async (id: string) => (await getDb().select().from(user).where(eq(user.id, id)))[0]?.image ?? null;
const load = (path: string | null) => GET(new Request(ORIGIN), { params: Promise.resolve({ id: String(path).replace("/avatar/", "") }) });

beforeAll(async () => {
  Object.assign(process.env, { DATABASE_URL: "", DATA_DIR: join(dir, "db"), APP_URL: ORIGIN, AUTH_SECRET: "nur-fuer-tests-0000000000000000000" });
  process.chdir(join(root, "apps/web"));
  await migrateDb();
  await getDb().insert(user).values(["a", "b"].map((id) => ({ id, name: id, username: id, email: `${id}@example.test` })));
}, 30_000);
afterAll(() => {
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});

it("liefert das Bild unter einer eigenen Adresse und merkt sich beim Nutzer nur diese", async () => {
  await saveAvatar("a", picture("erstes"));
  const first = await imageOf("a");
  expect(first).toMatch(/^\/avatar\/[0-9a-f-]{36}$/);
  const response = await load(first);
  expect([response.status, response.headers.get("content-type"), await response.text()]).toEqual([200, "image/webp", "erstes"]);
  expect(response.headers.get("cache-control")).toContain("immutable");
  expect(fullImageUrl(first)).toBe(ORIGIN + first);
  expect(fullImageUrl(null)).toBeNull();
});

it("gibt einem neuen Bild eine neue Adresse und löscht das alte", async () => {
  const old = await imageOf("a");
  await saveAvatar("a", picture("zweites", "image/png"));
  const next = await imageOf("a");
  expect(next).not.toBe(old);
  expect((await load(old)).status).toBe(404);
  expect(await (await load(next)).text()).toBe("zweites");
  await saveAvatar("a", null);
  expect([await imageOf("a"), (await load(next)).status]).toEqual([null, 404]);
});

it("löscht das Bild mit dem Konto und nimmt nur echte Bilder an", async () => {
  await saveAvatar("b", picture("b"));
  await expect(saveAvatar("b", picture("<svg/>", "image/svg+xml"))).rejects.toThrow();
  expect(await getDb().select().from(avatars)).toHaveLength(1);
  await getDb().delete(user).where(eq(user.id, "b"));
  expect(await getDb().select().from(avatars)).toHaveLength(0);
});

it("lässt über die Anmeldung keine fremde Bildadresse zu", async () => {
  const call = (path: string, body: object, cookie = "") =>
    getAuth().handler(new Request(`${ORIGIN}/api/auth${path}`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, cookie }, body: JSON.stringify(body) }));
  const foreign = "https://fremd.example/pixel.png";
  const signUp = await call("/sign-up/email", { name: "carla", username: "carla", email: "carla@example.test", password: "nur-ein-test-123", terms: true, image: foreign });
  expect(signUp.status).toBe(200);
  const update = await call("/update-user", { image: foreign }, signUp.headers.get("set-cookie")?.split(";")[0]);
  expect(update.status).toBe(404);
  const [carla] = await getDb().select().from(user).where(eq(user.username, "carla"));
  expect(carla?.image).toBeNull();
});

it("zieht bisherige Bilder beim Update um", async () => {
  const db = new PGlite();
  const files = readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort();
  const run = (list: string[]) => list.reduce((done, f) => done.then(() => db.exec(readFileSync(join("drizzle", f), "utf8")).then(() => {})), Promise.resolve());
  await run(files.filter((f) => f < "0010"));
  const demo = "http://localhost:3000/demo/avatar/demo-1";
  for (const [id, image] of [["alt", picture("alt", "image/jpeg")], ["demo", demo], ["fremd", "https://fremd.example/x.png"], ["ohne", null]])
    await db.query(`insert into "user" (id, name, email, image) values ($1, $1, $1, $2)`, [id, image]);
  await run(files.filter((f) => f >= "0010" && f < "0011"));
  const { rows } = await db.query<{ id: string; image: string | null; type: string | null; text: string | null }>(
    `select u.id, u.image, a.type, convert_from(a.data, 'UTF8') as text from "user" u left join avatars a on u.image = '/avatar/' || a.id order by u.id`,
  );
  expect(rows).toEqual([
    { id: "alt", image: expect.stringMatching(/^\/avatar\//), type: "image/jpeg", text: "alt" },
    { id: "demo", image: demo, type: null, text: null },
    { id: "fremd", image: null, type: null, text: null },
    { id: "ohne", image: null, type: null, text: null },
  ]);
  await db.close();
}, 30_000);

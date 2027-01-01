import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { link, linkedName, readState, returnPath, signState, unlink } from "../apps/web/src/server/discord/link";
import { discordKeys } from "../apps/web/src/server/env";
import { seal, sealOldLinks, unseal } from "../apps/web/src/server/discord/vault";
import { discordLinks, user } from "../apps/web/src/server/schema";
import { eq } from "drizzle-orm";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
const keys = { DISCORD_CLIENT_ID: "app", DISCORD_CLIENT_SECRET: "geheim", DISCORD_BOT_TOKEN: "bot", DISCORD_GUILD_ID: "server" };
const rowOf = async (id: string) => (await getDb().select().from(discordLinks).where(eq(discordLinks.userId, id)))[0];
const linkOf = async (id: string) => {
  const row = await rowOf(id);
  return row ? { discordId: unseal(row.discordId), discordName: await linkedName(id) } : null;
};
let calls: string[];
let joinStatus = 201;

beforeAll(async () => {
  Object.assign(process.env, { DATABASE_URL: "", DATA_DIR: join(dir, "db"), AUTH_SECRET: "test-geheimnis", ...keys });
  process.chdir(join(root, "apps/web"));
  await migrateDb();
  await getDb().insert(user).values(["anna", "ben"].map((id) => ({ id, name: id, username: id })));
}, 30_000);
afterAll(() => {
  vi.unstubAllGlobals();
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  calls = [];
  joinStatus = 201;
  // Der Code steht hier gleich für die Kennung bei Discord.
  vi.stubGlobal("fetch", async (address: string, init: RequestInit = {}) => {
    const path = address.replace("https://discord.com/api/v10", "");
    calls.push(`${init.method ?? "GET"} ${path}`);
    if (path === "/oauth2/token") return Response.json({ access_token: (init.body as URLSearchParams).get("code") });
    if (path === "/users/@me") return Response.json({ id: new Headers(init.headers).get("authorization")!.slice(7), username: "name", global_name: null });
    return new Response(path.startsWith("/guilds") && joinStatus === 204 ? null : "{}", { status: path.startsWith("/guilds") ? joinStatus : 200 });
  });
});

it("verbindet, holt auf den Server und macht den Schlüssel danach ungültig", async () => {
  expect(await link("anna", "d1")).toBe("ok");
  expect(calls).toEqual(["POST /oauth2/token", "GET /users/@me", "PUT /guilds/server/members/d1", "POST /oauth2/token/revoke"]);
  expect(await linkOf("anna")).toMatchObject({ discordId: "d1", discordName: "name" });
});

it("speichert Kennung und Namen verschlüsselt und holt alte Einträge nach", async () => {
  expect(JSON.stringify(await rowOf("anna"))).not.toMatch(/"d1"|"name"/);
  await getDb().insert(discordLinks).values({ userId: "ben", discordId: "alt", discordName: "Ben" });
  await sealOldLinks();
  expect((await rowOf("ben"))?.discordId).toBe(seal("alt"));
  expect(await linkOf("ben")).toEqual({ discordId: "alt", discordName: "Ben" });
  expect(unseal("v1.kaputt")).toBeNull();
  await unlink("ben");
});

it("gibt ein Discord-Konto nie an ein zweites TeleJam-Konto", async () => {
  expect(await link("ben", "d1")).toBe("belegt");
  expect(await linkOf("ben")).toBeNull();
  expect((await linkOf("anna"))?.discordId).toBe("d1");
  expect(calls).toContain("POST /oauth2/token/revoke");
});

it("wechselt das Discord-Konto und trennt es wieder", async () => {
  joinStatus = 204; // schon auf dem Server
  expect(await link("anna", "d2")).toBe("ok");
  expect((await linkOf("anna"))?.discordId).toBe("d2");
  await unlink("anna");
  expect(await linkOf("anna")).toBeNull();
});

it("speichert nichts, wenn der Beitritt scheitert, und macht den Schlüssel trotzdem ungültig", async () => {
  joinStatus = 403;
  await expect(link("ben", "d3")).rejects.toThrow("403");
  expect(await linkOf("ben")).toBeNull();
  expect(calls.at(-1)).toBe("POST /oauth2/token/revoke");
});

it("nimmt nur den eigenen, unveränderten Stand und führt nie auf fremde Seiten", async () => {
  const state = await signState("anna", "n1", "/s/abc");
  expect(await readState(state)).toEqual({ userId: "anna", nonce: "n1", next: "/s/abc" });
  expect(await readState(`${state}x`)).toBeNull();
  expect(await readState(undefined)).toBeNull();
  for (const wish of ["https://boese.test", "//boese.test", "/s/../x", "/s/a?b", null]) expect(returnPath(wish)).toBe("/einstellungen");
});

it("verlangt alle vier Angaben oder keine", () => {
  process.env.DISCORD_BOT_TOKEN = "";
  expect(() => discordKeys()).toThrow("DISCORD_BOT_TOKEN");
  for (const name of Object.keys(keys)) process.env[name] = "";
  expect(discordKeys()).toBeNull();
});

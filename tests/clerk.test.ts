import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { currentUser, signedInUser } from "../apps/web/src/server/auth";
import { deleteAccount, profileFor } from "../apps/web/src/server/clerk";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { clerkEnabled } from "../apps/web/src/server/env";
import { blockUser, unblockUser } from "../apps/web/src/server/staff";
import { user } from "../apps/web/src/server/schema";

// Clerk selbst, soweit wir es brauchen
const clerk = vi.hoisted(() => ({ userId: null as string | null, accounts: new Map<string, string>(), down: false }));
vi.mock("@clerk/nextjs/server", () => {
  const known = (id: string) => {
    if (clerk.down) throw new Error("nicht erreichbar");
    if (!clerk.accounts.has(id)) throw Object.assign(new Error("Not Found"), { status: 404 });
  };
  const users = {
    getUser: async (id: string) => (known(id), { username: clerk.accounts.get(id), legalAcceptedAt: null, createdAt: 1798800000000 }),
    deleteUser: async (id: string) => (known(id), clerk.accounts.delete(id)),
  };
  return { auth: async () => ({ userId: clerk.userId }), clerkClient: async () => ({ users }) };
});

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
const createdAt = new Date("2027-01-01T12:00:00Z");

beforeAll(async () => {
  Object.assign(process.env, { DATABASE_URL: "", DATA_DIR: join(dir, "db") });
  process.chdir(join(root, "apps/web")); // Dort liegen die Migrationen.
  await migrateDb();
}, 30_000);
afterAll(() => {
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});

it("legt zum Clerk-Konto genau ein Profil an, auch bei gleichzeitigen Anfragen", async () => {
  const account = { id: "user_mia", username: "Mia_K", createdAt };
  const rows = await Promise.all([profileFor(account), profileFor(account), profileFor(account)]);
  expect(new Set(rows.map((r) => r.id))).toEqual(new Set(["user_mia"]));
  expect(rows[0]).toMatchObject({ name: "Mia_K", username: "mia_k", email: null, termsAcceptedAt: createdAt });
  expect(await getDb().select().from(user)).toHaveLength(1);
});

it("weicht bei vergebenem oder fehlendem Namen aus", async () => {
  expect((await profileFor({ id: "user_zwei", username: "mia_k", createdAt })).username).toMatch(/^mia_k_[0-9a-f]{4}$/);
  expect((await profileFor({ id: "user_drei", username: null, createdAt })).username).toMatch(/^gast_[0-9a-f]{6}$/);
});

it("kennt Gäste, Gesperrte und gelöschte Konten", async () => {
  Object.assign(process.env, { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x", CLERK_SECRET_KEY: "sk_test_x" });
  clerk.accounts.set("user_rudi", "rudi");
  expect(await currentUser()).toBeNull();
  clerk.userId = "user_rudi";
  expect(await currentUser()).toMatchObject({ id: "user_rudi", username: "rudi" });

  const [chefin] = await getDb().insert(user).values({ id: "user_chefin", name: "Chefin", username: "chefin", role: "admin" }).returning();
  expect(await blockUser(chefin!, "user_rudi", "Beleidigungen", 0)).toBeNull();
  expect(await currentUser()).toBeNull();
  expect(await signedInUser()).toMatchObject({ blockedReason: "Beleidigungen" });
  await unblockUser(chefin!, "user_rudi");
  expect(await currentUser()).not.toBeNull();

  clerk.down = true;
  await expect(deleteAccount("user_rudi")).rejects.toThrow();
  clerk.down = false;
  expect(await currentUser()).not.toBeNull();
  await deleteAccount("user_rudi");
  // Die Anmeldung gilt bei Clerk noch kurz weiter. Ein neues Profil darf dabei nicht entstehen.
  expect(await currentUser()).toBeNull();
  expect((await getDb().select().from(user)).map((u) => u.id)).not.toContain("user_rudi");
});

it("gilt nur mit beiden Schlüsseln", () => {
  const keys = (NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: string, CLERK_SECRET_KEY: string) =>
    Object.assign(process.env, { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY });
  keys("", "");
  expect(clerkEnabled()).toBe(false);
  keys("pk_test_x", "");
  expect(clerkEnabled).toThrow(/fehlt/);
  keys("pk_test_x", "sk_test_x");
  expect(clerkEnabled()).toBe(true);
  keys("", "");
});

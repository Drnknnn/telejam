import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePostgres, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import { mkdirSync } from "node:fs";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PgliteDatabase<typeof schema>;

// Server und Next.js laden dieses Modul getrennt, die lokale Datenbank verträgt aber nur eine Instanz.
const shared = globalThis as typeof globalThis & { __flickDb?: { db: Db; migrate: () => Promise<void> } };

function connect() {
  const migrationsFolder = "./drizzle";
  const url = process.env.DATABASE_URL;
  if (url) {
    const db = drizzlePostgres(postgres(url), { schema });
    return {
      db: db as PostgresJsDatabase<typeof schema> as unknown as Db,
      migrate: () => migratePostgres(db, { migrationsFolder }),
    };
  }
  const dir = process.env.DATA_DIR ?? "./.data/db";
  mkdirSync(dir, { recursive: true });
  const db = drizzlePglite(new PGlite(dir), { schema });
  return { db, migrate: () => migratePglite(db, { migrationsFolder }) };
}

const instance = () => (shared.__flickDb ??= connect());

export const getDb = (): Db => instance().db;
export const migrateDb = () => instance().migrate();

import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const DIR = "apps/web/drizzle";

it("stellt die Kennungen der Channels um und nimmt alles mit", async () => {
  const db = new PGlite();
  const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
  const at = files.findIndex((f) => f.startsWith("0017"));
  for (const f of files.slice(0, at)) await db.exec(readFileSync(`${DIR}/${f}`, "utf8"));
  await db.exec(`
    insert into "user" (id, name, username, created_at) values ('dauerkino-action', 'TeleJam Action', 'channel.action', '2027-01-01T10:00:00.123456Z'), ('dauerkino-6725db13', 'Eigener', 'dauerkino.6725db13', now()), ('mia', 'Mia', 'mia', now());
    insert into films (title) values ('Congo');
    insert into watch_sessions (id, host_id, title, provider, starts_at, tags) values ('dauerkino-action', 'dauerkino-action', 'TeleJam Action', 'youtube', now(), '{Chill}'), ('abc', 'mia', 'Mias Jam', 'youtube', now(), '{}');
    insert into cinemas (id, title, description, position, cursor) values ('dauerkino-action', 'TeleJam Action', '', 0, 7), ('dauerkino-6725db13', 'Eigener', '', 1, 0);
    insert into cinema_films (cinema_id, position, video, seconds, film_id) values ('dauerkino-action', 0, 'x', 5400, 1);
    insert into avatars (id, user_id, type, data) values ('bild', 'dauerkino-6725db13', 'image/webp', '\\x0102');
    insert into follows (follower_id, host_id) values ('mia', 'dauerkino-action');
    insert into reminders (user_id, session_id) values ('mia', 'dauerkino-action'), ('mia', 'abc');
    insert into messages (id, session_id, user_id, text) values ('m1', 'dauerkino-action', 'mia', 'Hallo');
  `);
  const all = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows;
  const tables = (await all("select tablename from pg_tables where schemaname = 'public'")).map((t) => String(t.tablename));
  const counts = () => Promise.all(tables.map(async (t) => [t, (await all(`select count(*)::int as n from "${t}"`))[0]!.n]));
  const before = await counts();

  await db.exec(readFileSync(`${DIR}/${files[at]}`, "utf8"));

  expect(await counts()).toEqual(before);
  for (const t of tables) expect(JSON.stringify(await all(`select * from "${t}"`))).not.toContain("dauerkino-");
  expect(await all(`select username, created_at::text as at from "user" where id = 'channel-action'`)).toEqual([{ username: "channel.action", at: expect.stringContaining(".123456") }]);
  expect(await all("select host_id, tags from watch_sessions where id = 'channel-action'")).toEqual([{ host_id: "channel-action", tags: ["Chill"] }]);
  expect(await all("select cursor from cinemas where id = 'channel-action'")).toEqual([{ cursor: 7 }]);
  expect(await all("select host_id from watch_sessions where id = 'abc'")).toEqual([{ host_id: "mia" }]);
  await db.close();
});

"use server";

import { parseFilmLink, type Provider } from "@flickmates/shared";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isCountry } from "@/lib/countries";
import { sessionStatus } from "@/lib/status";
import { REPORT_CATEGORIES, type ReportCategory } from "@/lib/reports";
import { MAX_TAGS, TAGS } from "@/lib/tags";
import { currentUser, requireUser } from "@/server/auth";
import { AVATAR_DATA, roomUser, saveAvatar } from "@/server/avatars";
import { viewerCountry } from "@/server/country";
import { deleteAccount } from "@/server/clerk";
import { getDb } from "@/server/db";
import { unlink } from "@/server/discord/link";
import { modAtDemoHosts, removeDemo, seedDemo } from "@/server/demo";
import { appUrl, clerkEnabled, demoEnabled } from "@/server/env";
import { ensureFilm, findLink, saveLink, searchFilms, type FilmHit } from "@/server/films";
import { follows, reminders, user, watchSessions } from "@/server/schema";
import { saveModeration } from "@/server/moderation";
import type { ModEntry } from "@/server/rooms";
import { createReport, findTarget, parseTarget } from "@/server/reports";
import { getHub } from "@/server/store";
import { signRoomToken } from "@/server/token";
import { checkVideo } from "@/server/youtube";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false, error }) as const;

const filmRef = z.object({ tmdbId: z.number().int().positive().nullable(), filmId: z.number().int().positive().nullable() });
const provider = z.enum(["netflix", "prime", "youtube", "demo"]);

export async function searchFilmsAction(query: string): Promise<Result<{ hits: FilmHit[] }>> {
  const me = await requireUser();
  try {
    return { ok: true, hits: await searchFilms(z.string().max(100).parse(query), await viewerCountry(me)) };
  } catch (error) {
    console.error(error);
    return fail("Die Filmsuche antwortet gerade nicht.");
  }
}

export async function findLinkAction(ref: unknown, rawProvider: unknown): Promise<{ url: string | null }> {
  await requireUser();
  const film = await ensureFilm(filmRef.parse(ref)).catch(() => null);
  return { url: film ? await findLink(film, provider.parse(rawProvider)) : null };
}

/** Prüft einen eingefügten YouTube-Link. Gespeichert wird dabei nichts. */
export async function checkVideoAction(input: string): Promise<Result<{ url: string; title: string | null; onYoutube: boolean }>> {
  await requireUser();
  const link = parseFilmLink(z.string().max(2000).parse(input));
  if (link?.provider !== "youtube") return fail("Das ist kein Link zu einem YouTube-Video.");
  const { title, problem, onYoutube = false } = await checkVideo(link.url);
  return problem && !onYoutube ? fail(problem) : { ok: true, url: link.url, title, onYoutube };
}

const newSession = z.object({
  /** null bei einem beliebigen YouTube-Video */
  film: filmRef.nullable(),
  provider,
  url: z.string().max(2000),
  /** Der Player im Browser des Hosts hat gemeldet, dass das Video nur auf YouTube läuft. */
  onYoutube: z.boolean().default(false),
  title: z.string().trim().min(3, "Der Titel braucht mindestens 3 Zeichen.").max(80),
  description: z.string().trim().max(1000),
  startsAt: z.iso.datetime(),
  isPrivate: z.boolean(),
  tags: z.array(z.enum(TAGS)).max(MAX_TAGS, `Höchstens ${MAX_TAGS} Stichworte.`),
});

export async function createSessionAction(input: unknown): Promise<Result<{ id: string }>> {
  const me = await requireUser();
  const parsed = newSession.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Bitte prüfe deine Angaben.");
  const data = parsed.data;
  const startsAt = new Date(data.startsAt);
  if (startsAt.getTime() < Date.now() - 5 * 60_000) return fail("Die Startzeit liegt in der Vergangenheit.");

  const film = data.film && (await ensureFilm(data.film).catch(() => null));
  if (!film && (data.film || data.provider !== "youtube")) return fail("Bitte wähle einen Film aus der Suche.");

  let url: string | null = null;
  let onYoutube = false;
  if (film && data.provider === "demo") {
    if (!demoEnabled()) return fail("Der Demo-Player ist hier nicht verfügbar.");
    url = `${appUrl()}/demo/watch/${film.id}`;
  } else if (data.url) {
    const link = parseFilmLink(data.url);
    if (link?.provider !== data.provider) return fail("Dieser Link gehört nicht zu einem Film beim gewählten Dienst.");
    url = link.url;
    if (link.provider === "youtube") {
      const check = await checkVideo(url);
      if (check.problem && !check.onYoutube) return fail(check.problem);
      onYoutube = data.onYoutube || Boolean(check.onYoutube);
    } else if (film && url !== (await findLink(film, data.provider))) await saveLink(film.id, data.provider, url, "host");
  } else if (data.provider === "youtube") {
    return fail("Bitte füge den YouTube-Link ein.");
  } else if (film) {
    url = await findLink(film, data.provider as Provider);
  }

  const id = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  await getDb().insert(watchSessions).values({
    id,
    hostId: me.id,
    filmId: film?.id ?? null,
    provider: data.provider,
    url,
    onYoutube,
    title: data.title,
    description: data.description || null,
    startsAt,
    tags: data.tags,
    isPrivate: data.isPrivate,
  });
  revalidatePath("/");
  return { ok: true, id };
}

export async function roomTokenAction(sessionId: string): Promise<Result<{ token: string }>> {
  const me = await requireUser();
  const [row] = await getDb().select().from(watchSessions).where(eq(watchSessions.id, sessionId));
  if (!row) return fail("Diesen Jam gibt es nicht.");
  const status = sessionStatus(row);
  if (status !== "open" && status !== "live") return fail("Die Lobby ist gerade nicht offen.");
  return { ok: true, token: await signRoomToken(me.id, sessionId) };
}

export async function toggleJoinAction(sessionId: string) {
  const me = await requireUser(`/s/${sessionId}`);
  const db = getDb();
  const mine = and(eq(reminders.userId, me.id), eq(reminders.sessionId, sessionId));
  const removed = await db.delete(reminders).where(mine).returning();
  if (!removed.length) await db.insert(reminders).values({ userId: me.id, sessionId }).onConflictDoNothing();
  // Die Zusage steht auch auf der Startseite.
  revalidatePath("/", "layout");
}

/** Das Willkommens-Popup kommt nur einmal, auf jedem Gerät. */
export async function welcomedAction() {
  const me = await requireUser();
  await getDb()
    .update(user)
    .set({ welcomedAt: new Date() })
    .where(and(eq(user.id, me.id), isNull(user.welcomedAt)));
}

export async function cancelSessionAction(sessionId: string) {
  const me = await requireUser();
  const [row] = await getDb()
    .select({ id: watchSessions.id })
    .from(watchSessions)
    .where(and(eq(watchSessions.id, sessionId), eq(watchSessions.hostId, me.id)));
  if (row) await getHub()?.end(row.id);
  redirect("/");
}

export async function toggleFollowAction(hostId: string, username: string) {
  const me = await requireUser(`/u/${username}`);
  if (me.id === hostId) return;
  const db = getDb();
  const mine = and(eq(follows.followerId, me.id), eq(follows.hostId, hostId));
  const removed = await db.delete(follows).where(mine).returning();
  if (!removed.length) await db.insert(follows).values({ followerId: me.id, hostId }).onConflictDoNothing();
  revalidatePath("/", "layout");
}

const country = z.string().refine(isCountry, "Bitte wähle ein Land aus der Liste.");

/** Aus dem Formular zum Planen, ohne den Umweg über die Einstellungen. */
export async function setCountryAction(input: unknown): Promise<Result> {
  const me = await requireUser();
  const parsed = country.safeParse(input);
  if (!parsed.success) return fail("Bitte wähle ein Land aus der Liste.");
  await getDb().update(user).set({ country: parsed.data, updatedAt: new Date() }).where(eq(user.id, me.id));
  return { ok: true };
}

const profileInput = z.object({
  country,
  name: z.string().trim().min(2, "Der Name braucht mindestens 2 Zeichen.").max(40),
  bio: z.string().trim().max(300),
  showReactions: z.boolean(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  /** Fehlt es, bleibt das Bild, wie es ist. */
  image: z
    .string()
    .max(80_000, "Das Bild ist zu groß.")
    .regex(AVATAR_DATA)
    .nullable()
    .optional(),
});

export async function updateProfileAction(input: unknown): Promise<Result> {
  const me = await requireUser();
  const parsed = profileInput.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Bitte prüfe deine Angaben.");
  const { image, ...profile } = parsed.data;
  if (image !== undefined) await saveAvatar(me.id, image);
  const [saved] = await getDb()
    .update(user)
    .set({ ...profile, bio: profile.bio || null, updatedAt: new Date() })
    .where(eq(user.id, me.id))
    .returning();
  if (saved) await getHub()?.updateUser(roomUser(saved), saved.showReactions);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Löscht das Konto bei Clerk und danach bei uns. Beim eingebauten Login macht das Better Auth. */
export async function deleteAccountAction(username: string): Promise<Result> {
  const me = await requireUser();
  if (!clerkEnabled()) return fail("Das geht hier nicht.");
  if (z.string().parse(username).trim().replace(/^@/, "").toLowerCase() !== me.username) return fail("Der Name stimmt nicht.");
  try {
    await deleteAccount(me.id);
    return { ok: true };
  } catch (error) {
    console.error(error);
    return fail("Das hat nicht geklappt. Versuch es noch einmal.");
  }
}

export async function unlinkDiscordAction() {
  await unlink((await requireUser()).id);
  revalidatePath("/einstellungen");
}

/** Über den Raum-Verwalter, damit auch offene Chats sofort Bescheid wissen. */
async function moderate(entry: ModEntry) {
  await (getHub()?.moderate(entry) ?? saveModeration(entry));
  revalidatePath("/moderation");
}

export async function addModAction(_previous: unknown, form: FormData): Promise<Result> {
  const me = await requireUser("/moderation");
  const name = String(form.get("username") ?? "").trim().replace(/^@/, "").toLowerCase().slice(0, 40);
  const [who] = await getDb().select({ id: user.id }).from(user).where(eq(user.username, name));
  if (!who) return fail("Diesen Nutzernamen gibt es nicht. Er steht im Profil hinter dem @.");
  if (who.id === me.id) return fail("Als Host darfst du in deinem Kanal schon alles.");
  await moderate({ hostId: me.id, byId: me.id, action: "mod", userId: who.id });
  return { ok: true };
}

export async function removeModAction(userId: string) {
  const me = await requireUser("/moderation");
  await moderate({ hostId: me.id, byId: me.id, action: "unmod", userId });
}

export async function unbanAction(userId: string) {
  const me = await requireUser("/moderation");
  await moderate({ hostId: me.id, byId: me.id, action: "unban", userId });
}

const reportInput = z.object({
  category: z.enum(Object.keys(REPORT_CATEGORIES) as [ReportCategory, ...ReportCategory[]], "Bitte wähle einen Grund."),
  detail: z.string().trim().min(10, "Bitte beschreib kurz, was passiert ist.").max(2000),
  email: z.union([z.literal(""), z.email("Diese E-Mail-Adresse ist nicht gültig.").max(200)]),
});

/** Geht auch ohne Konto, das verlangt das Gesetz über digitale Dienste. */
export async function reportAction(_previous: unknown, form: FormData): Promise<Result> {
  const me = await currentUser();
  const get = (key: string) => String(form.get(key) ?? "").trim().slice(0, 3000);
  const parsed = reportInput.safeParse({ category: get("category"), detail: get("detail"), email: get("email") });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Bitte prüfe deine Angaben.");
  const known = { username: get("username"), sessionId: get("sessionId") };
  const target = await findTarget(known.username || known.sessionId ? known : parseTarget(get("target")));
  if (!target) return fail("Das finden wir nicht. Kopier am besten den Link aus der Adresszeile.");
  const { category, detail, email } = parsed.data;
  const problem = await createReport(target, { reporterId: me?.id ?? null, email: me ? null : email || null, category, detail });
  return problem ? fail(problem) : { ok: true };
}

/** Nur in der Entwicklung: füllt oder leert das Testsystem. Die Sperre sitzt in seedDemo und removeDemo. */
export async function demoDataAction(_previous: unknown, form: FormData): Promise<Result<{ message: string }>> {
  try {
    if (form.get("do") === "remove") {
      await removeDemo();
      revalidatePath("/", "layout");
      return { ok: true, message: "Testdaten entfernt." };
    }
    if (form.get("do") === "mod") {
      const me = await requireUser("/testdaten");
      for (const entry of await modAtDemoHosts(me.id)) await moderate(entry);
      return { ok: true, message: "Du bist jetzt Mod bei allen Demo-Hosts. Öffne einen laufenden Jam und klick im Chat auf einen Namen." };
    }
    await seedDemo();
    revalidatePath("/", "layout");
    return { ok: true, message: "Testdaten angelegt. In ein paar Sekunden füllen sich die Räume." };
  } catch (error) {
    console.error(error);
    return fail(error instanceof Error ? error.message : "Das hat nicht geklappt.");
  }
}

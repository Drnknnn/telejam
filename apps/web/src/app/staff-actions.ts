"use server";

import { STAFF_ROLES } from "@flickmates/shared";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { BREAKS, type BreakKey } from "@/lib/breaks";
import { isIcon } from "@/lib/dauerkino";
import { BLOCK_LENGTHS } from "@/lib/roles";
import { requireAdmin, requireStaff } from "@/server/auth";
import { AVATAR_DATA } from "@/server/avatars";
import { createCinema, deleteCinema, loadCinemas, moveCinema, saveCinema, stopFilm, type CinemaFilm } from "@/server/cinemas";
import { matchVideo, type Match } from "@/server/match";
import { decideReport } from "@/server/reports";
import { blockUser, endSession, setRole, unblockUser } from "@/server/staff";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false, error }) as const;
const CHECK = "Bitte prüfe deine Angaben.";

/** Nach einem Eingriff stimmen auch Startseite, Leiste und Profile nicht mehr. */
function done(problem: string | null): Result {
  if (problem) return fail(problem);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function decideReportAction(_previous: unknown, form: FormData): Promise<Result> {
  const me = await requireStaff();
  const parsed = z
    .object({ id: z.coerce.number().int().positive(), decision: z.enum(["none", "messages", "session", "block"]), note: z.string().trim().max(500) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(CHECK);
  return done(await decideReport(me, parsed.data.id, parsed.data.decision, parsed.data.note || null));
}

export async function blockAction(userId: string, _previous: unknown, form: FormData): Promise<Result> {
  const me = await requireStaff();
  const parsed = z
    .object({ reason: z.string().trim().max(500), days: z.enum(Object.keys(BLOCK_LENGTHS) as [string, ...string[]]) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(CHECK);
  return done(await blockUser(me, userId, parsed.data.reason, Number(parsed.data.days)));
}

export async function unblockAction(userId: string) {
  await unblockUser(await requireStaff(), userId);
  done(null);
}

export async function endSessionAction(sessionId: string, _previous: unknown, form: FormData): Promise<Result> {
  const me = await requireStaff();
  return done(await endSession(me, sessionId, String(form.get("reason") ?? "").trim().slice(0, 300)));
}

export async function setRoleAction(userId: string, _previous: unknown, form: FormData): Promise<Result> {
  const me = await requireAdmin();
  const role = z.enum([...STAFF_ROLES, "none"]).safeParse(form.get("role"));
  if (!role.success) return fail(CHECK);
  return done(await setRole(me, userId, role.data === "none" ? null : role.data));
}

const picture = z
  .string()
  .max(80_000, "Das Bild ist zu groß.")
  .refine((value) => isIcon(value) || AVATAR_DATA.test(value), "Dieses Bild geht nicht. Nimm ein PNG, JPG oder WebP.");
const title = z.string().trim().min(3, "Der Titel braucht mindestens 3 Zeichen.").max(40, "Der Titel darf höchstens 40 Zeichen haben.");
const entryId = z.number().int().positive();
const cinemaInput = z.object({
  title,
  description: z.string().trim().max(500, "Die Beschreibung darf höchstens 500 Zeichen haben."),
  picture: picture.nullable(),
  active: z.boolean(),
  breaks: z.array(z.enum(Object.keys(BREAKS) as [BreakKey, ...BreakKey[]])).max(50),
  films: z
    .array(
      z.object({
        id: entryId.nullable(),
        video: z.string().regex(/^[\w-]{11}$/),
        seconds: z.number().int().min(60, "Ein Video muss mindestens eine Minute lang sein.").max(6 * 3600, "Ein Video darf höchstens sechs Stunden lang sein."),
        film: z.object({ tmdbId: entryId.nullable(), filmId: entryId.nullable() }),
      }),
    )
    .max(300, "Höchstens 300 Filme je Channel."),
  resumeAt: z.number().int().min(0).max(299).nullable(),
  known: z.array(entryId),
});

const foundVideos = z.array(z.object({ video: z.string().regex(/^[\w-]{11}$/), title: z.string().max(300), seconds: z.number().int().positive() })).max(10);

/** Erkennt die Filme hinter einigen Videos einer Playlist. Gespeichert wird dabei nichts. */
export async function matchVideosAction(videos: unknown): Promise<Result<{ matches: Match[] }>> {
  await requireAdmin();
  const parsed = foundVideos.safeParse(videos);
  if (!parsed.success) return fail(CHECK);
  return { ok: true, matches: await Promise.all(parsed.data.map(matchVideo)) };
}

export async function saveCinemaAction(id: string, input: unknown): Promise<Result<{ films: CinemaFilm[]; image: string | null }>> {
  const me = await requireAdmin();
  const parsed = cinemaInput.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? CHECK);
  const result = done(await saveCinema(me, id, parsed.data));
  if (!result.ok) return result;
  const [room] = await loadCinemas([id]);
  return { ok: true, films: room?.films ?? [], image: room?.image ?? null };
}

export async function createCinemaAction(_previous: unknown, form: FormData): Promise<Result> {
  const me = await requireAdmin();
  const parsed = z.object({ title, picture }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? CHECK);
  const room = await createCinema(me, parsed.data.title, parsed.data.picture);
  if ("error" in room) return fail(room.error);
  redirect(`/verwaltung/channels/${room.id}`);
}

export async function deleteCinemaAction(id: string): Promise<Result> {
  const problem = await deleteCinema(await requireAdmin(), id);
  if (problem) return fail(problem);
  done(null);
  redirect("/verwaltung/channels");
}

export async function moveCinemaAction(id: string, step: -1 | 1) {
  await moveCinema(await requireAdmin(), id, step === 1 ? 1 : -1);
  done(null);
}

export async function stopFilmAction(id: string): Promise<Result> {
  await stopFilm(await requireAdmin(), id);
  return done(null);
}

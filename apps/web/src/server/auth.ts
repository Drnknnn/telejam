import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { DEFAULT_ZONE } from "@/lib/days";
import { isAdmin, isBlocked, isStaff } from "@/lib/roles";
import { clerkUser } from "./clerk";
import { getDb } from "./db";
import { appUrl, authSecret, clerkEnabled } from "./env";
import * as schema from "./schema";
import { getHub } from "./store";

/** Der eingebaute Login. Mit Schlüsseln von Clerk ist er abgeschaltet. */
const create = () =>
  betterAuth({
    appName: "TeleJam",
    baseURL: appUrl(),
    secret: authSecret(),
    database: drizzleAdapter(getDb(), { provider: "pg", schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 8 },
    // Das Profil ändert nur updateProfileAction. Hier ließe sich sonst jede fremde Bildadresse eintragen.
    disabledPaths: ["/update-user"],
    user: {
      additionalFields: { termsAcceptedAt: { type: "date", required: false, input: false, returned: false } },
      // Alles Weitere löscht die Datenbank über die Verknüpfungen mit. Nur die offenen Räume wissen davon nichts.
      deleteUser: { enabled: true, afterDelete: async ({ id }) => void (await getHub()?.remove(id)) },
    },
    hooks: {
      before: createAuthMiddleware(async ({ path, body }) => {
        if (path === "/sign-up/email" && body?.terms !== true)
          throw new APIError("BAD_REQUEST", { code: "TERMS_REQUIRED", message: "Bitte stimme zuerst den Bedingungen zu." });
        // Kurz nach dem Anmelden ginge es sonst ohne Passwort.
        if (path === "/delete-user" && !body?.password)
          throw new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD", message: "Bitte gib dein Passwort ein." });
      }),
    },
    databaseHooks: {
      user: { create: { before: async (data) => ({ data: { ...data, image: null, termsAcceptedAt: new Date() } }) } },
      session: {
        create: {
          before: async ({ userId }) => {
            const [who] = await getDb().select().from(schema.user).where(eq(schema.user.id, userId));
            if (who && isBlocked(who))
              throw new APIError("FORBIDDEN", { code: "ACCOUNT_BLOCKED", message: `Dieses Konto ist ${who.blockedUntil ? `bis ${who.blockedUntil.toLocaleString("de-DE", { timeZone: DEFAULT_ZONE, dateStyle: "long", timeStyle: "short" })}` : "dauerhaft"} gesperrt. Grund: ${who.blockedReason}` });
          },
        },
      },
    },
    plugins: [username({ minUsernameLength: 3, maxUsernameLength: 24 }), nextCookies()],
    telemetry: { enabled: false },
  });

let instance: ReturnType<typeof create> | undefined;
export const getAuth = () => (instance ??= create());

export type CurrentUser = typeof schema.user.$inferSelect;

/** Wer angemeldet ist, auch wenn das Konto gesperrt wurde. Nur für die Anmeldeseite, sonst currentUser. */
export const signedInUser = cache(async (): Promise<CurrentUser | null> => {
  if (clerkEnabled()) return clerkUser();
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const [row] = await getDb().select().from(schema.user).where(eq(schema.user.id, session.user.id));
  return row ?? null;
});

export async function currentUser(): Promise<CurrentUser | null> {
  const who = await signedInUser();
  return who && isBlocked(who) ? null : who;
}

export async function requireUser(next?: string): Promise<CurrentUser> {
  return (await currentUser()) ?? redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
}

/** Für alle anderen gibt es die Verwaltung nicht. */
export async function requireStaff(): Promise<CurrentUser> {
  const me = await requireUser("/verwaltung");
  return isStaff(me) ? me : notFound();
}

export async function requireAdmin(): Promise<CurrentUser> {
  const me = await requireUser("/verwaltung");
  return isAdmin(me) ? me : notFound();
}

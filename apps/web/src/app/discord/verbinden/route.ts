import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth";
import { STATE_COOKIE, authorizeUrl, returnPath, signState } from "@/server/discord/link";
import { appUrl, discordEnabled } from "@/server/env";

/** Liegt nicht unter /api, weil die Anmeldung von Clerk dort nicht geprüft wird. */
export async function GET(request: Request) {
  if (!discordEnabled()) return new Response(null, { status: 404 });
  const next = returnPath(new URL(request.url).searchParams.get("next"));
  const me = await requireUser(next);
  const nonce = crypto.randomUUID();
  (await cookies()).set(STATE_COOKIE, await signState(me.id, nonce, next), {
    httpOnly: true,
    sameSite: "lax",
    secure: appUrl().startsWith("https:"),
    path: "/discord",
    maxAge: 600,
  });
  redirect(authorizeUrl(nonce).href);
}

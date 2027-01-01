import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { currentUser } from "@/server/auth";
import { STATE_COOKIE, link, readState, type LinkResult } from "@/server/discord/link";
import { appUrl, discordEnabled } from "@/server/env";

export async function GET(request: Request) {
  if (!discordEnabled()) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const jar = await cookies();
  const state = await readState(jar.get(STATE_COOKIE)?.value);
  jar.delete({ name: STATE_COOKIE, path: "/discord" });
  const me = await currentUser();
  const code = query.get("code");

  let result: LinkResult = "fehler";
  if (me && state?.userId === me.id && state.nonce === query.get("state")) {
    if (query.get("error") === "access_denied") result = "abgebrochen";
    else if (code)
      result = await link(me.id, code).catch((error: Error) => {
        console.error(`Discord-Konto nicht verbunden: ${error.message}`);
        return "fehler";
      });
  }
  redirect(`${appUrl()}${state?.next ?? "/einstellungen"}?discord=${result}`);
}

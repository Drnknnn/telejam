import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { appUrl, clerkEnabled } from "@/server/env";

// authorizedParties: Eine Anmeldung von einer anderen Adresse derselben Domain gilt hier nicht.
const clerk = clerkMiddleware(() => undefined, () => ({ authorizedParties: [appUrl()], signInUrl: "/login", signUpUrl: "/register" }));

/** Prüft bei jeder Anfrage die Anmeldung bei Clerk. Beim eingebauten Login ist hier nichts zu tun. */
export default function proxy(request: NextRequest, event: NextFetchEvent) {
  return clerkEnabled() ? clerk(request, event) : NextResponse.next();
}

export const config = { matcher: ["/((?!_next/|api/|avatar/|demo/).*)"] };

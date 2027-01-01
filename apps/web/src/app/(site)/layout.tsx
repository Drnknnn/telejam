import { Search } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { AuthProvider } from "@/components/auth-provider";
import { AutoRefresh } from "@/components/auto-refresh";
import { KofiButton } from "@/components/kofi-button";
import { LegalLinks } from "@/components/legal";
import { Logo } from "@/components/logo";
import { Rail } from "@/components/rail";
import { TabBar } from "@/components/tab-bar";
import { TimeZoneCookie } from "@/components/time-zone-cookie";
import { UserMenu } from "@/components/user-menu";
import { TIME_ZONE_COOKIE } from "@/lib/countries";
import { isStaff } from "@/lib/roles";
import { currentUser } from "@/server/auth";
import { clerkEnabled, demoEnabled, sourceUrl } from "@/server/env";
import { followedHosts } from "@/server/queries";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const me = await currentUser();
  const hosts = me ? await followedHosts(me.id) : [];
  return (
    <AuthProvider>
      <div className="group/site flex min-h-dvh flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-4 border-b border-line bg-night px-4 sm:px-6">
          <AutoRefresh />
          <TimeZoneCookie known={(await cookies()).get(TIME_ZONE_COOKIE)?.value} />
          <div className="flex items-center gap-6 md:flex-1">
            <Logo />
            <Link href="/stoebern" className="py-2 font-semibold hover:text-lilac max-md:hidden">
              Stöbern
            </Link>
            <Link href="/hilfe" className="-ml-1 py-2 font-semibold hover:text-lilac max-md:hidden">
              So geht’s
            </Link>
          </div>
          <form action="/suche" role="search" className="relative hidden w-full max-w-md md:block">
            <Search aria-hidden className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
            <input
              name="q"
              type="search"
              aria-label="Suche"
              placeholder="Film, Jam oder Host"
              className="field rounded-full border-transparent bg-panel py-2.5 pl-11 text-sm"
            />
          </form>
          <div className="flex items-center justify-end gap-3 md:flex-1">
            <Link href="/suche" aria-label="Suche" className="p-2 text-muted hover:text-text md:hidden">
              <Search className="size-5" />
            </Link>
            {me ? (
              <>
                <Link href="/planen" className="btn btn-quiet max-md:hidden">
                  Jam planen
                </Link>
                <UserMenu user={me} staff={isStaff(me)} clerk={clerkEnabled()} />
              </>
            ) : (
              <>
                <Link href="/login" className="px-2 py-2 text-sm font-semibold hover:text-lilac max-md:hidden">
                  Anmelden
                </Link>
                <Link href="/register" className="btn btn-primary py-2">
                  Konto erstellen
                </Link>
              </>
            )}
          </div>
        </header>
        <div className="flex flex-1">
          <Rail followed={hosts} />
          <main className="min-w-0 flex-1">{children}</main>
        </div>
        <footer className="lg:group-has-[[data-lobby]]/site:hidden border-t border-line px-6 py-5 text-sm text-muted">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <LegalLinks>
              <Link href="/hilfe" className="hover:text-text">
                So geht’s
              </Link>
              <Link href="/plugin" className="hover:text-text">
                Plugin
              </Link>
              <Link href="/mitmachen" className="hover:text-text">
                Mitmachen
              </Link>
              <a href={sourceUrl()} target="_blank" rel="noreferrer" className="hover:text-text">
                GitHub
              </a>
              {demoEnabled() && (
                <Link href="/testdaten" className="hover:text-text">
                  Testdaten
                </Link>
              )}
            </LegalLinks>
            <KofiButton />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer" className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/tmdb.svg" alt="The Movie Database (TMDB)" width={108} height={14} />
            </a>
            <p className="min-w-0 flex-1 basis-72">
              <span lang="en">This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.</span>{" "}
              Verfügbarkeit von JustWatch, Film-Links von{" "}
              <a href="https://www.wikidata.org/" className="underline hover:text-text">
                Wikidata
              </a>
              .
            </p>
          </div>
        </footer>
        <TabBar username={me?.username ?? null} />
      </div>
    </AuthProvider>
  );
}

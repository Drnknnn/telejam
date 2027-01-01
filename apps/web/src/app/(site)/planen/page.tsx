import type { Metadata } from "next";
import { CreateForm } from "@/components/create-form";
import { countryOptions } from "@/lib/countries";
import { requireUser } from "@/server/auth";
import { viewerCountry } from "@/server/country";
import { tagsFor } from "@/lib/tags";
import { demoEnabled, discordEnabled } from "@/server/env";
import { filmByTmdbId } from "@/server/films";

export const metadata: Metadata = { title: "Jam planen" };

export default async function Page({ searchParams }: { searchParams: Promise<{ film?: string | string[] }> }) {
  const wish = (await searchParams).film;
  const tmdbId = typeof wish === "string" && /^\d{1,9}$/.test(wish) ? Number(wish) : null;
  const me = await requireUser(tmdbId ? `/planen?film=${tmdbId}` : "/planen");
  const country = await viewerCountry(me);
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-8">
      <h1 className="display mb-8 text-5xl sm:text-6xl">Jam planen</h1>
      <CreateForm demo={demoEnabled()} initialCountry={country} initialFilm={tmdbId ? await filmByTmdbId(tmdbId, country) : null} countries={countryOptions()} choices={tagsFor(discordEnabled())} />
    </div>
  );
}

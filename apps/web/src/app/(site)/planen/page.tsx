import type { Metadata } from "next";
import { CreateForm } from "@/components/create-form";
import { countryOptions } from "@/lib/countries";
import { requireUser } from "@/server/auth";
import { viewerCountry } from "@/server/country";
import { tagsFor } from "@/lib/tags";
import { demoEnabled, discordEnabled } from "@/server/env";

export const metadata: Metadata = { title: "Jam planen" };

export default async function Page() {
  const me = await requireUser("/planen");
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-8">
      <h1 className="display mb-8 text-5xl sm:text-6xl">Jam planen</h1>
      <CreateForm demo={demoEnabled()} initialCountry={await viewerCountry(me)} countries={countryOptions()} choices={tagsFor(discordEnabled())} />
    </div>
  );
}

import type { Metadata } from "next";
import { ClerkAccount } from "@/components/clerk-account";
import { DiscordAccount } from "@/components/discord-account";
import { DeleteAccount } from "@/components/delete-account";
import { ProfileForm } from "@/components/profile-form";
import { countryOptions } from "@/lib/countries";
import { requireUser } from "@/server/auth";
import { linkedName } from "@/server/discord/link";
import { clerkEnabled, discordEnabled } from "@/server/env";
import { viewerCountry } from "@/server/country";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function Page() {
  const me = await requireUser("/einstellungen");
  const { name, bio, color, image, showReactions } = me;
  const country = await viewerCountry(me);
  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-8">
      <h1 className="display mb-10 text-6xl">Einstellungen</h1>
      <ProfileForm user={{ name, bio, color, image, country, showReactions }} suggested={!me.country} countries={countryOptions()} />
      {discordEnabled() && <DiscordAccount name={await linkedName(me.id)} />}
      {clerkEnabled() ? <ClerkAccount username={me.username!} /> : <DeleteAccount />}
    </div>
  );
}

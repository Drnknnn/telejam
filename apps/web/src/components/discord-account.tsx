import { unlinkDiscordAction } from "@/app/actions";
import { DiscordResult } from "./discord-result";

export function DiscordAccount({ name }: { name: string | null }) {
  return (
    <section id="discord" className="mt-14 scroll-mt-24 border-t border-line pt-8">
      <h2 className="font-semibold">Discord</h2>
      <p className="mt-1.5 text-sm text-muted">
        {name ? (
          <>
            Verbunden mit <strong className="text-text">{name}</strong>. Geh in Discord in den Sprachkanal „Foyer“, dann verschiebt dich unser Bot in den Raum deines Jams.
          </>
        ) : (
          "Sprich oder hör über Discord. Mit dem Verbinden trittst du auch unserem Discord-Server bei."
        )}
      </p>
      <DiscordResult />
      {name ? (
        <form action={unlinkDiscordAction}>
          <button className="btn btn-quiet mt-4">Discord trennen</button>
        </form>
      ) : (
        <a href="/discord/verbinden" className="btn btn-quiet mt-4">
          Discord verbinden
        </a>
      )}
    </section>
  );
}

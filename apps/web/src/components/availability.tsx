import { PROVIDER_NAMES, type Provider } from "@flickmates/shared";
import { Check, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { countryName, isStreaming, type Offers } from "@/lib/countries";

interface Props {
  film: string;
  provider: Provider;
  country: string;
  /** null, wenn es keine Angaben gibt */
  offers: Offers | null;
  /** Auch zeigen, wenn alles passt */
  always?: boolean;
  /** In der Lobby, damit sie beim Ändern des Landes offen bleibt */
  newTab?: boolean;
}

/** Sagt vor dem Start, ob der Film im Land des Betrachters läuft. Jeder schaut mit dem eigenen Abo. */
export function Availability({ film, provider, country, offers, always = false, newTab = false }: Props) {
  if (!isStreaming(provider) || !offers || (offers[provider] && !always)) return null;
  const change = (
    <Link href="/einstellungen#country" target={newTab ? "_blank" : undefined} className="underline hover:text-text">
      Land ändern
    </Link>
  );
  if (offers[provider])
    return (
      <p className="flex items-start gap-2 text-muted">
        <Check aria-hidden className="mt-1 size-4 shrink-0 text-lilac" />
        <span>
          In deinem Land ({countryName(country)}) bei {PROVIDER_NAMES[provider]} im Abo. {change}
        </span>
      </p>
    );
  const other = provider === "netflix" ? "prime" : "netflix";
  return (
    <div className="flex items-start gap-3 rounded-xl bg-panel p-4">
      <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-[#f5d565]" />
      <p className="text-muted">
        <strong className="text-text">
          „{film}“ läuft in deinem Land ({countryName(country)}) wohl nicht bei {PROVIDER_NAMES[provider]}.
        </strong>{" "}
        {offers[other] && `Bei ${PROVIDER_NAMES[other]} ist er im Abo, dieser Jam läuft aber über ${PROVIDER_NAMES[provider]}. `}
        Schau vor dem Start kurz nach, die Angaben von JustWatch sind nicht immer aktuell. {change}
      </p>
    </div>
  );
}

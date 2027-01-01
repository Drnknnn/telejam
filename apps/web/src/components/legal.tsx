import Link from "next/link";
import { operator } from "@/server/env";

export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl px-4 py-12 leading-relaxed sm:px-8 [&_a]:text-lilac [&_a]:underline [&_h2]:mt-10 [&_h2]:mb-2 [&_h2]:scroll-mt-24 [&_h2]:text-xl [&_h2]:font-bold [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
      <h1 className="display text-5xl break-words hyphens-auto sm:text-6xl">{title}</h1>
      {updated && <p className="text-muted">Stand: {updated}</p>}
      {children}
    </article>
  );
}

/** Name und Anschrift aus der Umgebung. Fehlende Angaben fallen auf, statt still zu fehlen. */
export function OperatorAddress() {
  const { name, address, email, website } = operator();
  if (!name || !address.length || !email)
    return <p className="text-[#f5d565]">Hier fehlen noch die Angaben des Betreibers (OPERATOR_NAME, OPERATOR_ADDRESS, OPERATOR_EMAIL).</p>;
  return (
    <>
      <p>
        {[name, ...address].map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </p>
      <p>
        E-Mail: <a href={`mailto:${email}`}>{email}</a>
        {website && (
          <span className="block">
            Website: <a href={website}>{website.replace(/^https?:\/\//, "")}</a>
          </span>
        )}
      </p>
    </>
  );
}

const LINKS = [
  ["/impressum", "Impressum"],
  ["/datenschutz", "Datenschutz"],
  ["/nutzungsbedingungen", "Nutzungsbedingungen"],
  ["/melden", "Inhalt melden"],
] as const;

export function LegalLinks({ children }: { children?: React.ReactNode }) {
  return (
    <nav aria-label="Rechtliches" className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} className="hover:text-text">
          {label}
        </Link>
      ))}
      {children}
    </nav>
  );
}

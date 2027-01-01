import Link from "next/link";
import { When } from "@/components/time";
import { requireStaff } from "@/server/auth";
import { staffHistory } from "@/server/staff";

export default async function Page() {
  await requireStaff();
  const log = await staffHistory();
  if (!log.length) return <p className="text-muted">Hier steht, was das Team tut. Bisher ist nichts passiert.</p>;
  return (
    <ul className="max-w-3xl divide-y divide-line border-y border-line">
      {log.map((l) => (
        <li key={l.id} className="flex justify-between gap-5 py-3">
          <span className="min-w-0 break-words">
            {l.username && (
              <>
                <Link href={`/verwaltung/konten/${l.username}`} className="font-semibold hover:text-lilac">
                  {l.name}
                </Link>{" "}
              </>
            )}
            {l.detail}
            <span className="block text-sm text-muted">{l.by ?? "System"}</span>
          </span>
          <span className="shrink-0 text-sm text-muted">
            <When iso={l.at.toISOString()} />
          </span>
        </li>
      ))}
    </ul>
  );
}

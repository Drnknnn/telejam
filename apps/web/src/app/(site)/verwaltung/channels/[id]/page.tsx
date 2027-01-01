import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CinemaEditor } from "@/components/staff/cinema-editor";
import { iconPath } from "@/lib/dauerkino";
import { requireAdmin } from "@/server/auth";
import { loadCinemas, onAir } from "@/server/cinemas";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const [room] = await loadCinemas([(await params).id]);
  if (!room) notFound();
  const { cinema, films, image } = room;
  const { id, title, description, active, breaks } = cinema;
  return (
    <div className="max-w-3xl">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="display text-4xl">{title}</h2>
        <div className="flex gap-2">
          <Link href="/verwaltung/channels" className="btn btn-quiet">
            <ChevronLeft aria-hidden className="size-4" /> Alle Channels
          </Link>
          {active && (
            <Link href={`/s/${id}`} className="btn btn-quiet">
              Zum Channel
            </Link>
          )}
        </div>
      </div>
      <CinemaEditor cinema={{ id, title, description, active, breaks, image: image ?? iconPath("klassiker") }} films={films} air={onAir(room)} now={Date.now()} />
    </div>
  );
}

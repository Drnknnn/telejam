import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { DemoPlayer } from "@/components/demo-player";
import { getDb } from "@/server/db";
import { demoEnabled } from "@/server/env";
import { films } from "@/server/schema";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!demoEnabled() || !/^\d{1,9}$/.test(id)) notFound();
  const [film] = await getDb()
    .select({ title: films.title, runtime: films.runtime, poster: films.poster, backdrop: films.backdrop })
    .from(films)
    .where(eq(films.id, Number(id)));
  if (!film) notFound();
  return <DemoPlayer film={film} />;
}

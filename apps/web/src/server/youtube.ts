export interface VideoCheck {
  title: string | null;
  /** Warum das Video nicht geht, sonst null */
  problem: string | null;
}

/** Fragt YouTube nach dem Titel und ob das Video auf anderen Seiten laufen darf. Antwortet YouTube nicht, spricht nichts dagegen. */
export async function checkVideo(url: string): Promise<VideoCheck> {
  const res = await fetch(`https://www.youtube.com/oembed?${new URLSearchParams({ format: "json", url })}`, {
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (res?.status === 401 || res?.status === 403)
    return { title: null, problem: "Dieses Video darf nur auf YouTube selbst laufen. Bitte nimm ein anderes." };
  if (res?.status === 400 || res?.status === 404)
    return { title: null, problem: "Dieses Video gibt es bei YouTube nicht oder es ist privat." };
  const data = res?.ok ? ((await res.json().catch(() => null)) as { title?: string } | null) : null;
  return { title: data?.title ?? null, problem: null };
}

export const hasTmdb = () => Boolean(process.env.TMDB_API_KEY);

export class TmdbError extends Error {
  status: number;
  constructor(status: number) {
    super(`TMDB antwortet mit ${status}`);
    this.status = status;
  }
}

export async function tmdb<T>(path: string, params: Record<string, string> = {}, timeout = 8000): Promise<T> {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  url.search = new URLSearchParams({ language: "de-DE", ...params, api_key: process.env.TMDB_API_KEY! }).toString();
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new TmdbError(res.status);
  return res.json() as Promise<T>;
}

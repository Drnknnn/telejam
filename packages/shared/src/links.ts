export type Provider = "netflix" | "prime" | "youtube" | "demo";

export interface FilmLink {
  provider: Provider;
  contentId: string;
  url: string;
}

export const PROVIDER_NAMES: Record<Provider, string> = {
  netflix: "Netflix",
  prime: "Prime Video",
  youtube: "YouTube",
  demo: "Demo-Player",
};

const AMAZON_HOST = /^(www\.)?amazon\.(de|com|co\.uk|co\.jp)$/;

/**
 * YouTube läuft eingebettet in der Lobby, alles andere im eigenen Tab mit Plugin.
 * onYoutube = YouTube erlaubt das Video nur auf der eigenen Seite, etwa wegen einer Altersbeschränkung.
 */
export const playsInLobby = (provider: Provider, onYoutube = false) => provider === "youtube" && !onYoutube;

/** Erkennt einen Link zu Netflix, Prime oder YouTube und bringt ihn auf die abspielbare Form. */
export function parseFilmLink(input: string): FilmLink | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();

  if (host === "netflix.com" || host === "www.netflix.com") {
    const id = url.pathname.match(/\/(?:watch|title)\/(\d{5,12})(?:\/|$)/)?.[1] ?? url.searchParams.get("jbv");
    return id && /^\d{5,12}$/.test(id) ? netflixLink(id) : null;
  }

  if (host === "primevideo.com" || host === "www.primevideo.com") {
    const id = url.pathname.match(/\/detail\/(?:[^/]+\/)?([A-Z0-9]{10,30})(?:\/|$)/)?.[1];
    return id
      ? { provider: "prime", contentId: id, url: `https://www.primevideo.com/detail/${id}?autoplay=1` }
      : null;
  }

  if (AMAZON_HOST.test(host)) {
    const id = url.pathname.match(/\/(?:gp\/video\/detail|dp|gp\/product)\/([A-Z0-9]{10,30})(?:\/|$)/)?.[1];
    const domain = host.startsWith("www.") ? host : `www.${host}`;
    return id
      ? { provider: "prime", contentId: id, url: `https://${domain}/gp/video/detail/${id}?autoplay=1` }
      : null;
  }

  if (host === "youtu.be" || /^((www|m)\.)?youtube\.com$/.test(host)) {
    const id =
      host === "youtu.be"
        ? url.pathname.slice(1)
        : (url.pathname.match(/^\/(?:embed|live)\/([^/]+)/)?.[1] ?? (url.pathname === "/watch" ? url.searchParams.get("v") : null));
    return id && /^[\w-]{11}$/.test(id)
      ? { provider: "youtube", contentId: id, url: `https://www.youtube.com/watch?v=${id}` }
      : null;
  }

  return null;
}

/** Kennung einer YouTube-Playlist. Automatische Mixe und private Listen („Später ansehen“) kann niemand anderes abrufen. */
export function parsePlaylist(input: string): string | null {
  if (!URL.canParse(input.trim())) return null;
  const url = new URL(input.trim());
  const list = url.searchParams.get("list");
  return /^((www|m)\.)?youtube\.com$|^youtu\.be$/.test(url.hostname.toLowerCase()) && list && /^(PL|UU|FL|OL)[\w-]{10,60}$/.test(list) ? list : null;
}

export function netflixLink(id: string): FilmLink {
  return { provider: "netflix", contentId: id, url: `https://www.netflix.com/watch/${id}` };
}

export function primeLink(asin: string): FilmLink {
  return {
    provider: "prime",
    contentId: asin,
    url: `https://www.amazon.de/gp/video/detail/${asin}?autoplay=1`,
  };
}

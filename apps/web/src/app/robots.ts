import type { MetadataRoute } from "next";

/** Jams sind kurzlebig und manche privat, deshalb bleiben Lobbys und alles Persönliche außen vor. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/s/", "/api/", "/verwaltung", "/moderation", "/einstellungen", "/planen"] } };
}

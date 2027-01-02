import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@flickmates/shared"],
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "discord.js"],
  images: { remotePatterns: [new URL("https://image.tmdb.org/t/p/**"), new URL("https://i.ytimg.com/vi/**")] },
  // Die Channels hießen zuerst Dauerkino. Geteilte Links von damals gehen weiter.
  redirects: async () =>
    [
      ["/s/dauerkino-:key", "/s/channel-:key"],
      ["/u/dauerkino.:key", "/u/channel.:key"],
      ["/verwaltung/dauerkino/dauerkino-:key", "/verwaltung/channels/channel-:key"],
      ["/verwaltung/channels/dauerkino-:key", "/verwaltung/channels/channel-:key"],
      ["/verwaltung/dauerkino", "/verwaltung/channels"],
    ].map(([source, destination]) => ({ source: source!, destination: destination!, permanent: true })),
};

export default config;

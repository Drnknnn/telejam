import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@flickmates/shared"],
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "discord.js"],
  images: { remotePatterns: [new URL("https://image.tmdb.org/t/p/**"), new URL("https://i.ytimg.com/vi/**")] },
};

export default config;

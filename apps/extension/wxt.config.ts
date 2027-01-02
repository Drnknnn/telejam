import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";
import { APP_ORIGIN, FILM_SITES, appPages } from "./lib/config";

export default defineConfig({
  // Eigener Ordner für die Live-Adresse, damit das lokale Plugin daneben bestehen bleibt.
  outDirTemplate: process.env.WXT_OUT ?? "{{browser}}-mv{{manifestVersion}}{{modeSuffix}}",
  modules: ["@wxt-dev/module-react"],
  vite: () => ({ plugins: [tailwindcss()] }),
  zip: {
    artifactTemplate: "telejam-{{browser}}.zip",
    // Den Quellcode für Mozilla packt scripts/stores.mjs, weil das ganze Repo dazugehört.
    zipSources: false,
  },
  manifest: ({ browser }) => ({
    // Lokal und auf Staging soll man das Plugin von dem aus dem Store unterscheiden können.
    name: { "https://telejam.tv": "TeleJam", "http://localhost:3000": "TeleJam (lokal)" }[APP_ORIGIN] ?? `TeleJam (${new URL(APP_ORIGIN).hostname})`,
    description: "Schaut Filme bei Netflix, Prime Video und YouTube synchron, mit Chat und Host neben dem Bild.",
    homepage_url: APP_ORIGIN,
    ...(browser === "firefox"
      ? {
          browser_specific_settings: {
            gecko: {
              id: "plugin@telejam.tv",
              // Ab hier fragt Firefox beim Installieren selbst nach der Zustimmung zu den Daten unten.
              strict_min_version: "140.0",
              data_collection_permissions: {
                // Film-Link des Hosts, Zustand des Players, Chat
                required: ["browsingActivity", "websiteActivity", "personalCommunications"],
              },
            },
          },
        }
      : { minimum_chrome_version: "116" }),
    permissions: ["storage", "alarms", "scripting"],
    // Damit sich das Plugin gleich nach dem Installieren in offenen TeleJam-Tabs melden kann.
    host_permissions: [appPages(browser)],
    web_accessible_resources: [
      { resources: ["room.html"], matches: [...FILM_SITES, appPages(browser)] },
    ],
  }),
});

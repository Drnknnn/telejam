import type { PageToPlugin, PluginToPage } from "@flickmates/shared";
import { APP_ORIGIN, appPages } from "@/lib/config";
import type { BridgeMessage } from "@/lib/messages";

/** Läuft auf der TeleJam-Seite und reicht den Beitritt an das Plugin weiter. */
export default defineContentScript({
  matches: [appPages(import.meta.env.BROWSER)],
  runAt: "document_start",
  main(ctx) {
    if (location.origin !== APP_ORIGIN) return;
    const announce = () => {
      const message: PluginToPage = {
        source: "flickmates-plugin",
        type: "installed",
        version: browser.runtime.getManifest().version,
      };
      window.postMessage(message, location.origin);
    };
    ctx.addEventListener(window, "message", (event: MessageEvent<PageToPlugin>) => {
      if (event.source !== window || event.data?.source !== "flickmates-page") return;
      // Nach einem Update des Plugins läuft dieses Skript in offenen Tabs weiter, darf aber nichts mehr aufrufen.
      if (ctx.isInvalid) return;
      const { data } = event;
      if (data.type === "detect") announce();
      if (data.type === "join")
        void browser.runtime.sendMessage<BridgeMessage>({ kind: "join", sessionId: data.sessionId, token: data.token });
      if (data.type === "openFilm") void browser.runtime.sendMessage<BridgeMessage>({ kind: "openFilm", sessionId: data.sessionId });
      if (data.type === "leave") void browser.runtime.sendMessage<BridgeMessage>({ kind: "leave" });
    });
    // Daran erkennt der Hintergrund, dass dieses Skript hier schon läuft.
    browser.runtime.onMessage.addListener(() => {});
    announce();
  },
});

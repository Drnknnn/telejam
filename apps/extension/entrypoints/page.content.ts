import { DEMO, FILM_SITES } from "@/lib/config";
import { keepQuiet } from "@/lib/quiet";

interface NetflixPlayers {
  getAllPlayerSessionIds(): string[];
  getVideoPlayerBySessionId(id: string): { seek(ms: number): void } | undefined;
}

/** Läuft im Kontext der Film-Seite, weil nur dort die Player-Schnittstelle erreichbar ist. */
export default defineContentScript({
  matches: [...FILM_SITES, ...DEMO],
  world: "MAIN",
  runAt: "document_start",
  main() {
    const root = document.documentElement;
    keepQuiet(window, () => root.hasAttribute("data-flickmates"));

    window.addEventListener("flickmates:seek", (event) => {
      const ms = (event as CustomEvent<unknown>).detail;
      if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return;
      const { netflix } = window as unknown as {
        netflix?: { appContext?: { state?: { playerApp?: { getAPI?(): { videoPlayer?: NetflixPlayers } } } } };
      };
      const players = netflix?.appContext?.state?.playerApp?.getAPI?.().videoPlayer;
      const ids = players?.getAllPlayerSessionIds() ?? [];
      const id = ids.find((i) => i.startsWith("watch-")) ?? ids[0];
      if (id) players?.getVideoPlayerBySessionId(id)?.seek(ms);
      else console.warn("[TeleJam] Netflix-Player nicht gefunden");
    });

    // Im Vollbild soll die Sidebar sichtbar bleiben, also geht die ganze Seite in den Vollbildmodus.
    const original = Element.prototype.requestFullscreen;
    Element.prototype.requestFullscreen = function (options) {
      return original.call(root.hasAttribute("data-flickmates") ? root : this, options);
    };
  },
});

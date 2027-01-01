import "@/lib/style.css";
import { createRoot } from "react-dom/client";
import { Wordmark } from "@flickmates/shared/react";
import { APP_ORIGIN } from "@/lib/config";
import { useBackground } from "@/lib/use-background";

const button = "w-full cursor-pointer rounded-full px-4 py-2.5 text-sm font-semibold";

function Popup() {
  const { state, player, post } = useBackground("popup");
  const room = state?.over ? null : state?.room;
  const open = (path: string) => void browser.tabs.create({ url: `${APP_ORIGIN}${path}` });
  return (
    <main className="w-72 space-y-3 bg-plum p-4">
      <h1>
        <Wordmark className="h-11 w-auto text-white" />
      </h1>
      {room ? (
        <>
          <div>
            <p className="font-display text-lg leading-tight font-extrabold">{room.title}</p>
            <p className="text-sm text-text/75">
              {room.filmTitle} · {room.count.all} im Jam
            </p>
          </div>
          {room.playback.started && player === "none" && (
            <button type="button" onClick={() => post({ kind: "openFilm" })} className={`${button} bg-lilac text-plum hover:bg-lilac-light`}>
              Film öffnen
            </button>
          )}
          <button type="button" onClick={() => open(`/s/${room.sessionId}`)} className={`${button} bg-white/10 hover:bg-white/20`}>
            Zur Lobby
          </button>
          <button type="button" onClick={() => post({ kind: "leave" })} className={`${button} bg-white/10 hover:bg-white/20`}>
            Jam verlassen
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-text/80">Such dir auf der Webseite einen Jam und geh in die Lobby. Zum Start öffnet sich der Film von selbst.</p>
          <button type="button" onClick={() => open("/")} className={`${button} bg-lilac text-plum hover:bg-lilac-light`}>
            Zum Programm
          </button>
        </>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Popup />);

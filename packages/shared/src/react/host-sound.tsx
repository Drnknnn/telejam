import { Volume2, VolumeX } from "lucide-react";
import { useState } from "react";

/** Lautstärke des Hosts, nur für einen selbst. Stumm merkt sich die Stelle des Reglers. */
export function useHostSound() {
  const [level, setLevel] = useState(1);
  const [muted, setMuted] = useState(false);
  return {
    volume: muted ? 0 : level,
    toggle: () => setMuted((m) => !m),
    change: (next: number) => {
      setMuted(next === 0);
      if (next > 0) setLevel(next);
    },
  };
}
export type HostSound = ReturnType<typeof useHostSound>;

export function MuteButton({ sound }: { sound: HostSound }) {
  const muted = sound.volume === 0;
  const label = muted ? "Host wieder anhören" : "Host stummschalten";
  const Icon = muted ? VolumeX : Volume2;
  return (
    <button type="button" aria-label={label} title={label} onClick={sound.toggle} className="shrink-0 cursor-pointer rounded p-1.5 text-text hover:bg-white/10">
      <Icon className="size-4" />
    </button>
  );
}

const SLIDER =
  "h-7 w-full cursor-pointer bg-center bg-no-repeat appearance-none outline-none [&::-moz-range-thumb]:size-2.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white";

/** Liegt im Bild des Hosts wie bei jedem Video: nur ein Lautsprecher, der Regler klappt erst beim Zeigen auf. */
export function HostVolume({ sound }: { sound: HostSound }) {
  const filled = `${sound.volume * 100}%`;
  return (
    <div className="group absolute right-2 bottom-2 flex items-center rounded-md bg-ink/75">
      <div className="flex w-0 items-center overflow-hidden transition-[width,padding] duration-150 group-hover:w-28 group-hover:px-2.5 group-has-focus-visible:w-28 group-has-focus-visible:px-2.5 [@media(hover:none)]:w-28 [@media(hover:none)]:px-2.5">
        <input
          type="range"
          aria-label="Lautstärke des Hosts"
          min={0}
          max={1}
          step={0.05}
          value={sound.volume}
          onChange={(e) => sound.change(Number(e.target.value))}
          style={{ backgroundImage: `linear-gradient(to right, #fff ${filled}, rgb(255 255 255 / 0.3) ${filled})`, backgroundSize: "100% 3px" }}
          className={SLIDER}
        />
      </div>
      <MuteButton sound={sound} />
    </div>
  );
}

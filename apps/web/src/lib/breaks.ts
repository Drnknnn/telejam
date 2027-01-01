/** Bilder für die Pausen im Dauerkino, als Dateien unter /pause. Erzeugt mit ComfyUI, siehe marke/README.md */
export const BREAKS = {
  popcorn: { name: "Popcorn in der Wanne", line: "Das Popcorn nimmt noch schnell ein Bad." },
  hamster: { name: "Hamster im Filmrad", line: "Unser Hamster lädt den nächsten Film." },
  waschbaer: { name: "Popcorn-Dieb", line: "Wir suchen noch den Popcorn-Dieb." },
  oma: { name: "Strickende Oma", line: "Oma strickt die letzte Rolle fertig." },
  enten: { name: "Enten vor dem Klo", line: "Die Schlange am Klo ist heute etwas länger." },
  krake: { name: "Krake im Vorführraum", line: "Unser Filmvorführer hat alle Arme voll zu tun." },
  goldfisch: { name: "Goldfisch mit 3D-Brille", line: "Er hat den Film schon fünfmal gesehen. Glaubt er." },
  sessel: { name: "Kinosessel beim Kaffee", line: "Auch Kinosessel brauchen mal eine Kaffeepause." },
  gespenst: { name: "Ängstliches Gespenst", line: "Ist der Film vorbei? Kann ich rauskommen?" },
  faultier: { name: "Faultier mit Besen", line: "Wir fegen nur kurz durch. Ganz kurz." },
} as const;
export type BreakKey = keyof typeof BREAKS;

export const isBreak = (key: string): key is BreakKey => key in BREAKS;
export const breakImage = (key: BreakKey) => `/pause/${key}.webp`;

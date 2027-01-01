/** Stichworte, mit denen Hosts ihre Session beschreiben. Danach lässt sich filtern. */
export const TAGS = [
  "Erstes Mal",
  "Rewatch",
  "Host mit Webcam",
  "Viel Gequatsche",
  "Ruhiger Chat",
  "Originalton",
  "Quiz danach",
  "Spoilerfrei",
  "Neue willkommen",
] as const;
export const MAX_TAGS = 3;

/** Läuft der Ton über Discord, gibt es keine Webcam. */
export const tagsFor = (viaDiscord: boolean) => TAGS.filter((t) => !viaDiscord || t !== "Host mit Webcam");

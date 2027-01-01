/** Rohmaterial für die Testdaten. Alle Personen sind erfunden. */

export interface DemoHost {
  name: string;
  username: string;
  bio: string;
  color: string;
  genres: string[];
}

export const HOSTS: DemoHost[] = [
  { name: "Mitternachtsmila", username: "mitternachtsmila", color: "#b07fdc", genres: ["Horror", "Thriller", "Mystery"], bio: "Horror ab 22 Uhr, Licht aus ist Pflicht. Ich erschrecke mich garantiert vor euch." },
  { name: "KinoKalle", username: "kinokalle", color: "#8181f8", genres: ["Action", "Abenteuer", "Krimi"], bio: "Explosionen, Einzeiler, Erdnussflips. Jeden Freitag Actionkino." },
  { name: "Leinwandlou", username: "leinwandlou", color: "#f28bb1", genres: ["Drama", "Liebesfilm"], bio: "Taschentücher bereitlegen. Ich zeige Filme, die hängen bleiben." },
  { name: "Raumschiff Robin", username: "raumschiff_robin", color: "#6ad0e0", genres: ["Science Fiction", "Abenteuer"], bio: "Sternzeit egal, Hauptsache Weltall. Physikfragen gern im Chat." },
  { name: "Popcornpit", username: "popcornpit", color: "#f5d565", genres: ["Komödie", "Familie", "Animation"], bio: "Gute Laune, schlechte Wortwitze. Kinder dürfen mitlesen." },
  { name: "Cutscene Cem", username: "cutscene_cem", color: "#f99f6b", genres: ["Action", "Science Fiction", "Fantasy"], bio: "Ich halte an, wenn ein guter Schnitt kommt. Es kommen viele gute Schnitte." },
  { name: "Die Filmdiebin", username: "filmdiebin", color: "#7fd99a", genres: ["Krimi", "Thriller"], bio: "Heist-Filme, Whodunits und wilde Theorien ab Minute fünf." },
  { name: "Omas Videothek", username: "omas_videothek", color: "#8fb8ff", genres: ["Drama", "Komödie", "Historie"], bio: "Klassiker aus dem Regal ganz hinten. Zurückspulen nicht vergessen." },
  { name: "Trickfilmtoni", username: "trickfilmtoni", color: "#f28bb1", genres: ["Animation", "Familie", "Fantasy"], bio: "Zeichentrick ist kein Genre, sondern eine Lebenseinstellung." },
  { name: "Nachtvorstellung", username: "nachtvorstellung", color: "#b07fdc", genres: ["Horror", "Science Fiction"], bio: "Für alle, die sowieso nicht schlafen können." },
  { name: "Doku Dana", username: "doku_dana", color: "#7fd99a", genres: ["Dokumentarfilm", "Historie", "Musik"], bio: "Wahre Geschichten, danach Quellencheck im Chat." },
  { name: "Reel Rashid", username: "reel_rashid", color: "#8181f8", genres: ["Thriller", "Drama", "Krimi"], bio: "Zwei Filme pro Woche, beide mit Nachbesprechung." },
  { name: "Schnulzensara", username: "schnulzensara", color: "#f28bb1", genres: ["Liebesfilm", "Komödie"], bio: "Happy End oder ich will mein Geld zurück." },
  { name: "Drachenreiter Dave", username: "drachenreiter_dave", color: "#f99f6b", genres: ["Fantasy", "Abenteuer"], bio: "Extended Editions sind die einzigen Editions." },
  { name: "Sofakommando", username: "sofakommando", color: "#f5d565", genres: ["Action", "Komödie"], bio: "Wir sind zu dritt auf einem Zweisitzer. Platz ist trotzdem noch." },
  { name: "Plottwist Paula", username: "plottwist_paula", color: "#6ad0e0", genres: ["Mystery", "Thriller", "Science Fiction"], bio: "Spoiler gibt es bei mir nur aus Versehen." },
  { name: "Bernds Beamer", username: "bernds_beamer", color: "#8fb8ff", genres: ["Kriegsfilm", "Historie", "Action"], bio: "Drei Meter Leinwand, ein Beamer, viel Hintergrundwissen." },
  { name: "Ghibli Gwen", username: "ghibli_gwen", color: "#7fd99a", genres: ["Animation", "Fantasy"], bio: "Ruhige Filme, Tee und ein sehr netter Chat." },
  { name: "Soundtrack Selin", username: "soundtrack_selin", color: "#b07fdc", genres: ["Musik", "Drama", "Liebesfilm"], bio: "Ich höre Filme mehr, als dass ich sie sehe." },
  { name: "Trash Tobi", username: "trash_tobi", color: "#f99f6b", genres: ["Horror", "Komödie", "Science Fiction"], bio: "So schlecht, dass es wieder gut ist. Meistens jedenfalls." },
  { name: "Abspann Anni", username: "abspann_anni", color: "#8181f8", genres: ["Drama", "Mystery"], bio: "Wir bleiben sitzen, bis das Licht angeht." },
  { name: "Familie Flimmer", username: "familie_flimmer", color: "#f5d565", genres: ["Familie", "Animation", "Abenteuer"], bio: "Sonntags um vier, mit Kakao und drei Kindern im Hintergrund." },
  { name: "Kommissar Kino", username: "kommissar_kino", color: "#6ad0e0", genres: ["Krimi", "Mystery"], bio: "Wer den Täter zuerst errät, sucht den nächsten Film aus." },
  { name: "Wüstenwind", username: "wuestenwind", color: "#8fb8ff", genres: ["Abenteuer", "Science Fiction", "Drama"], bio: "Große Bilder, lange Filme, viele Pausen." },
];

const FIRST = "anna ben clara deniz emil finja greta hakan ida jonas kira luca mara nils olga paul quinn rosa sami tilda uwe vera willi yara zoe amir bela cora dario elif".split(" ");
const LAST = ["_kino", "schaut", "42", "_oslo", "liebtfilm", "88", "_reihe3", "mitpopcorn", "_ov", "im_sofa", "_07"];
/** 30 × 11 unterscheidbare Zuschauernamen */
export const VIEWER_NAMES = LAST.flatMap((l) => FIRST.map((f) => f + l));

export const COLORS = ["#8181f8", "#b07fdc", "#f28bb1", "#f99f6b", "#f5d565", "#7fd99a", "#6ad0e0", "#8fb8ff"];

const TITLES: Record<string, string[]> = {
  Horror: ["Licht aus, Decke hoch", "Wer zuerst schreit, verliert", "Gruselabend für Mutige", "Nur schauen, wenn die Tür zu ist"],
  Action: ["Einmal alles in die Luft, bitte", "Hirn aus, Bass an", "Verfolgungsjagd am Abend", "Fäuste und Flips"],
  Komödie: ["Lachen bis die Nachbarn klopfen", "Feierabend mit Pointen", "Schlechte Witze, guter Film", "Gute-Laune-Garantie"],
  Drama: ["Taschentücher bereit?", "Ein Film, der sitzen bleibt", "Großes Gefühlskino", "Danach reden wir drüber"],
  Thriller: ["Nägelkauen erlaubt", "Traut niemandem", "Spannung bis zur letzten Minute", "Ich habe da eine Theorie"],
  "Science Fiction": ["Kurs auf die Sterne", "Physik ist nur ein Vorschlag", "Zukunft, aber bitte mit Snacks", "Einmal All und zurück"],
  Animation: ["Zeichentrick für Große", "Bunt, laut, wunderbar", "Trickfilm am Nachmittag", "Kakao und Animation"],
  Fantasy: ["Drachen, Schwerter, Kartoffelchips", "Auf ins nächste Königreich", "Magie zum Mitmachen", "Die lange Fassung, natürlich"],
  Krimi: ["Wer war es? Tipps in den Chat", "Tatort Wohnzimmer", "Der Butler war es nicht", "Mitraten erwünscht"],
  Liebesfilm: ["Date-Abend für alle", "Kitsch ist kein Verbrechen", "Herzklopfen um acht", "Hach."],
  Familie: ["Sonntagskino für alle", "Kinder an die Fernbedienung", "Kuscheldecke und Kakao", "Familienabend mit Flimmern"],
  Mystery: ["Wir lösen das zusammen", "Achtet auf die Details", "Was ist hier eigentlich los?", "Rätselabend"],
  Abenteuer: ["Rucksack auf, los geht's", "Große Reise, großes Popcorn", "Ab in den Dschungel", "Schatzsuche zu hundert"],
  Dokumentarfilm: ["Wieder was gelernt", "Wahre Geschichte, echter Chat", "Doku mit Quellencheck", "Klüger ins Bett"],
};
const ANY_TITLES = ["Filmabend mit euch", "Endlich nachholen", "Der steht seit Jahren auf der Liste", "Wunschfilm der Community", "Spontan ins Kino", "Runde zwei, weil es so schön war"];

export const titlesFor = (genres: string[]) => {
  const fitting = genres.flatMap((g) => TITLES[g] ?? []);
  return fitting.length ? [...fitting, ...ANY_TITLES.slice(0, 2)] : ANY_TITLES;
};

export const DESCRIPTIONS = [
  "Kommt gern früher, wir quatschen vorher in der Lobby.",
  "Ich kenne den Film noch nicht, also bitte keine Spoiler im Chat.",
  "Nach der Hälfte machen wir fünf Minuten Snackpause.",
  "Nach dem Abspann bleiben wir noch da und reden über das Ende.",
  "Mikro ist an, Webcam vielleicht. Je nachdem, wie der Tag war.",
  "Zum dritten Mal in diesem Jahr und ich bereue nichts.",
];

export const LOBBY_CHAT = [
  "Hallo zusammen!", "Popcorn ist in der Mikrowelle", "Bin zum ersten Mal hier, hi", "Wie lange noch?", "Wer kennt den Film schon?",
  "Hab extra Feierabend gemacht", "Plugin läuft, ich bin bereit", "Ton an, Handy weg", "Letztes Mal war so gut", "Grüße aus Leipzig",
  "Snack-Check: Salzstangen", "Ich hole noch schnell Getränke", "Kurz warten, der Hund muss raus", "Freu mich seit Montag drauf",
];

export const FILM_CHAT = [
  "Diese Kamerafahrt", "Hahaha", "NEIN", "Warte, wer war das nochmal?", "Ich hab's gewusst", "Gänsehaut", "Der Soundtrack ist so gut",
  "Warum geht man da rein???", "Bitte nicht der Hund", "Achtung, jetzt kommt was", "Der spielt das großartig", "Popcorn schon leer, Hilfe",
  "Kann mir das jemand erklären", "Beste Szene bisher", "Das Licht in der Szene, wow", "Meine Theorie steht", "Okay, das war knapp",
  "Ich halte mir die Augen zu", "Den Satz klaue ich mir", "Schaue den zum fünften Mal und entdecke immer noch was", "Wer schneidet hier Zwiebeln",
  "Lieblingsszene!!", "Der Bösewicht hat aber einen Punkt", "Pause wäre super", "Das hatte ich ganz anders in Erinnerung", "Autsch",
];

export const HOST_CHAT = ["Achtet mal auf den Hintergrund", "Gleich kommt meine Lieblingsstelle", "Alle noch dabei?", "Schreibt eure Theorien rein", "Schön, dass ihr so viele seid"];

/** Demo-Hosts mit Stimme. Manche haben auch ein Bild, andere nur das Mikro an. */
export const HOST_CLIPS: Record<string, { file: 1 | 2 | 3; video: boolean }> = {
  "demo-host-mitternachtsmila": { file: 1, video: true },
  "demo-host-popcornpit": { file: 2, video: true },
  "demo-host-trash_tobi": { file: 2, video: true },
  "demo-host-omas_videothek": { file: 3, video: true },
  "demo-host-filmdiebin": { file: 1, video: false },
  "demo-host-kommissar_kino": { file: 2, video: false },
};

export interface ChannelFilm {
  /** Kennung des Videos bei YouTube */
  video: string;
  seconds: number;
  tmdbId: number;
  title: string;
  year: number;
  genres: string[];
}

/** Räume für den allerersten Start. Danach verwalten Admins alles unter /verwaltung/dauerkino. */
export const DAUERKINO_ROOMS = [
  { key: "action", title: "Dauerkino Action" },
  { key: "komoedie", title: "Dauerkino Komödie" },
  { key: "mystery", title: "Dauerkino Mystery" },
  { key: "abenteuer", title: "Dauerkino Abenteuer" },
] as const;

export const CINEMA_TEXT = "Automatisches Programm: Hier laufen rund um die Uhr kostenlose Filme von YouTube, für alle zur selben Zeit.";

/**
 * Anfangsprogramm des Dauerkinos, von Hand ausgewählt. Aufgenommen wird nur, was alle Punkte erfüllt:
 * - ganzer Film auf Deutsch auf einem offiziellen Kanal mit Lizenz, bisher Netzkino und Moviedome
 * - darf auf fremden Seiten laufen und ist mindestens in Deutschland und Österreich freigegeben
 * - laut TMDB höchstens FSK 12, denn es läuft rund um die Uhr und ohne Altersprüfung
 * Zuletzt geprüft am 1. Januar 2027. Verschwindet ein Video, überspringt es der Server von selbst.
 */
export const DAUERKINO_FILMS = {
  action: [
    { video: "EnIW0v1mijc", seconds: 5501, tmdbId: 146238, title: "Runner Runner", year: 2013, genres: ["Krimi", "Thriller", "Drama"] },
    { video: "Pi02ecWGXeo", seconds: 6294, tmdbId: 365222, title: "Ip Man 3", year: 2015, genres: ["Action", "Drama", "Historie"] },
    { video: "6-4NcFzvBZ8", seconds: 7027, tmdbId: 31600, title: "Target - Zielscheibe", year: 1985, genres: ["Action", "Thriller"] },
    { video: "Ku22KTQsQA8", seconds: 6422, tmdbId: 452551, title: "The Adventurers", year: 2017, genres: ["Action", "Abenteuer", "Krimi"] },
    { video: "tgAqBr-4MF0", seconds: 7161, tmdbId: 12395, title: "Halbblut", year: 1992, genres: ["Krimi", "Mystery", "Thriller"] },
    { video: "PIn7mFw2TXk", seconds: 5873, tmdbId: 398289, title: "Der Sturm - Life on the Line", year: 2016, genres: ["Drama", "Action", "Thriller"] },
    { video: "uBnxFxaRJHs", seconds: 8151, tmdbId: 435577, title: "The 12th Man - Kampf ums Überleben", year: 2017, genres: ["Kriegsfilm", "Drama"] },
    { video: "Y91K0O2oBoc", seconds: 6156, tmdbId: 149085, title: "Tai Chi Hero", year: 2012, genres: ["Action", "Abenteuer"] },
    { video: "Qt-Jkqk2BLM", seconds: 5849, tmdbId: 2162, title: "Der Chill Faktor", year: 1999, genres: ["Action", "Komödie", "Thriller"] },
    { video: "ZzbmkxdC_XQ", seconds: 6802, tmdbId: 137968, title: "Drift - Besiege die Welle", year: 2013, genres: ["Drama"] },
    { video: "zDnpjviLdWg", seconds: 5191, tmdbId: 44918, title: "Titanic 2 - Die Rückkehr", year: 2010, genres: ["Action", "Thriller", "Liebesfilm", "Abenteuer", "Drama"] },
  ],
  komoedie: [
    { video: "OV9Q7vei1hc", seconds: 7082, tmdbId: 1850, title: "Der Mondmann", year: 1999, genres: ["Komödie", "Drama"] },
    { video: "Z_pN2jJdAaI", seconds: 5627, tmdbId: 9414, title: "Agent Null Null Nix", year: 1997, genres: ["Komödie", "Krimi", "Action"] },
    { video: "cSHJSQV42I0", seconds: 5645, tmdbId: 8699, title: "Anchorman - Die Legende von Ron Burgundy", year: 2004, genres: ["Komödie"] },
    { video: "phtxNVuKVUE", seconds: 5737, tmdbId: 82687, title: "Unterwegs mit Mum", year: 2012, genres: ["Komödie"] },
    { video: "azb8UT54wK8", seconds: 5589, tmdbId: 9955, title: "Die Eisprinzen", year: 2007, genres: ["Komödie"] },
    { video: "Wc8aP79PMzk", seconds: 6141, tmdbId: 40223, title: "Operation Corned Beef", year: 1991, genres: ["Komödie", "Action"] },
    { video: "FAO83N2UmFQ", seconds: 5429, tmdbId: 353570, title: "Mister Malik und die Reise ins Glück", year: 2017, genres: ["Komödie", "Drama"] },
    { video: "na0VD_-Zack", seconds: 5677, tmdbId: 8873, title: "Wayne's World 2", year: 1993, genres: ["Komödie", "Musik"] },
    { video: "II3CDnYNS40", seconds: 6448, tmdbId: 38357, title: "Morning Glory", year: 2010, genres: ["Drama", "Komödie", "Liebesfilm"] },
    { video: "hLxdvYK2VUw", seconds: 5645, tmdbId: 44147, title: "Wild Target", year: 2010, genres: ["Action", "Komödie"] },
    { video: "NdU3cpg6jH4", seconds: 5800, tmdbId: 217412, title: "Da geht noch was!", year: 2013, genres: ["Komödie", "Drama", "Liebesfilm"] },
    { video: "kFwPqaj8xU8", seconds: 6035, tmdbId: 11469, title: "Ritter Jamal - Eine schwarze Komödie", year: 2001, genres: ["Komödie", "Fantasy", "Abenteuer"] },
    { video: "K5Hj7l9JpPo", seconds: 4891, tmdbId: 9417, title: "Leslie Nielsen ist sehr verdächtig", year: 1998, genres: ["Action", "Abenteuer", "Komödie"] },
    { video: "nc-ntFxIiZI", seconds: 7439, tmdbId: 12596, title: "Turbulenzen und andere Katastrophen", year: 1999, genres: ["Komödie", "Drama"] },
    { video: "c9NyD4fQhNw", seconds: 6047, tmdbId: 63274, title: "Hände wie Samt", year: 1979, genres: ["Komödie", "Liebesfilm"] },
    { video: "sE_6B3TzfHg", seconds: 5935, tmdbId: 10261, title: "Switch - Die Frau im Manne", year: 1991, genres: ["Fantasy", "Komödie"] },
    { video: "0jG_fmlrdGY", seconds: 5694, tmdbId: 121824, title: "Stand Up Guys", year: 2012, genres: ["Thriller", "Komödie", "Action", "Krimi"] },
    { video: "_RLBq1tNeJQ", seconds: 5897, tmdbId: 12312, title: "Joe Jedermann", year: 2001, genres: ["Komödie", "Liebesfilm", "Familie", "Drama"] },
    { video: "OPP1LsuCEo0", seconds: 5760, tmdbId: 46281, title: "Jerry Cotton", year: 2010, genres: ["Komödie", "Krimi"] },
    { video: "oUSaqcMYjZ8", seconds: 5375, tmdbId: 23945, title: "Carpool", year: 1996, genres: ["Familie", "Komödie"] },
  ],
  mystery: [
    { video: "lDQWZGy3lxY", seconds: 5900, tmdbId: 9667, title: "The Jacket", year: 2005, genres: ["Drama", "Mystery", "Science Fiction", "Thriller", "Fantasy"] },
    { video: "nqKaVN5aqQY", seconds: 6101, tmdbId: 800279, title: "Corner Office", year: 2023, genres: ["Komödie", "Mystery", "Drama"] },
    { video: "DzaBMY_6Rb8", seconds: 6074, tmdbId: 10606, title: "Das Philadelphia Experiment", year: 1984, genres: ["Science Fiction", "Abenteuer", "Thriller"] },
    { video: "AzxUL4B3F1o", seconds: 4930, tmdbId: 588064, title: "The Fare", year: 2018, genres: ["Mystery", "Thriller", "Liebesfilm", "Science Fiction"] },
    { video: "PydpDaYi67g", seconds: 5572, tmdbId: 9890, title: "Die Frauen von Stepford", year: 2004, genres: ["Komödie", "Science Fiction", "Horror"] },
    { video: "vsffIZQOlrI", seconds: 6489, tmdbId: 283384, title: "The Calling - Ruf des Bösen", year: 2014, genres: ["Thriller"] },
    { video: "oOg4-w-uvCc", seconds: 6691, tmdbId: 10778, title: "The Man Who Wasn't There", year: 2001, genres: ["Krimi", "Drama"] },
    { video: "vc8ebYpsSu0", seconds: 5552, tmdbId: 436274, title: "Radius - Tödliche Nähe", year: 2017, genres: ["Thriller", "Drama", "Horror"] },
    { video: "dMS5em4DjOE", seconds: 5011, tmdbId: 13363, title: "The Man from Earth", year: 2007, genres: ["Science Fiction", "Drama"] },
    { video: "jHldVQd23mY", seconds: 5406, tmdbId: 174772, title: "Europa Report", year: 2013, genres: ["Science Fiction", "Thriller", "Drama"] },
    { video: "b0iwD1Ne774", seconds: 5866, tmdbId: 9613, title: "Spider", year: 2002, genres: ["Thriller", "Drama"] },
    { video: "890bN7M-Wn8", seconds: 5316, tmdbId: 1153470, title: "The Last Spark of Hope", year: 2023, genres: ["Drama", "Science Fiction"] },
    { video: "juDxzeD_N4U", seconds: 6412, tmdbId: 832, title: "M - Eine Stadt sucht einen Mörder", year: 1931, genres: ["Drama", "Thriller", "Krimi"] },
    { video: "ETJWgWw9OSE", seconds: 6007, tmdbId: 9777, title: "Der Beweis - Liebe zwischen Genie und Wahnsinn", year: 2005, genres: ["Drama", "Mystery"] },
  ],
  abenteuer: [
    { video: "RJrEQp9wLgo", seconds: 6492, tmdbId: 10329, title: "Congo", year: 1995, genres: ["Action", "Abenteuer", "Science Fiction"] },
    { video: "1HNEdfQP5lI", seconds: 7401, tmdbId: 48492, title: "Detective Dee und das Geheimnis der Phantomflammen", year: 2010, genres: ["Action", "Abenteuer", "Drama", "Mystery"] },
    { video: "Cgjm3pxQxQs", seconds: 6240, tmdbId: 576026, title: "Mein Freund, der Kobold", year: 2019, genres: ["Fantasy", "Familie"] },
    { video: "R52kLfQ5ZTA", seconds: 6584, tmdbId: 1676, title: "Der Verwegene", year: 1967, genres: ["Western", "Liebesfilm"] },
    { video: "Ufx42I2W5ow", seconds: 5637, tmdbId: 328032, title: "Mara und der Feuerbringer", year: 2015, genres: ["Fantasy"] },
    { video: "5ebCv84krQ8", seconds: 5978, tmdbId: 360249, title: "The Last King - Der Erbe des Königs", year: 2016, genres: ["Action", "Abenteuer", "Drama", "Historie"] },
    { video: "zNbNT7J4v7w", seconds: 6890, tmdbId: 32909, title: "Mulan - Legende einer Kriegerin", year: 2009, genres: ["Abenteuer", "Drama", "Action"] },
    { video: "Ck2JaRDRjvE", seconds: 6009, tmdbId: 11370, title: "The Musketeer", year: 2001, genres: ["Abenteuer", "Action", "Liebesfilm"] },
    { video: "1JpRkJh9zIU", seconds: 7401, tmdbId: 217923, title: "Detective Dee und der Fluch des Seeungeheuers", year: 2013, genres: ["Action", "Krimi", "Fantasy", "Abenteuer"] },
    { video: "YICSxasSccE", seconds: 5417, tmdbId: 240483, title: "Robot Overlords", year: 2015, genres: ["Science Fiction", "Abenteuer", "Action"] },
    { video: "TI1WlKOouQ8", seconds: 6513, tmdbId: 34130, title: "Der Galgenstrick", year: 1978, genres: ["Komödie", "Western", "Liebesfilm"] },
    { video: "c34FE5gqYdA", seconds: 6340, tmdbId: 474392, title: "Samson - Der Auserwählte, Der Verratene, Der Triumphator", year: 2018, genres: ["Action", "Drama", "Abenteuer"] },
    { video: "hm4_i4DcKpY", seconds: 7600, tmdbId: 506763, title: "Detective Dee und die Legende der vier himmlischen Könige", year: 2018, genres: ["Action", "Fantasy", "Abenteuer", "Mystery"] },
  ],
} satisfies Record<string, ChannelFilm[]>;

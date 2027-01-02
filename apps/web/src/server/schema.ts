import type { Playback, Provider, StaffRole } from "@flickmates/shared";
import type { ReportCategory, ReportDecision } from "@/lib/reports";
import { sql } from "drizzle-orm";
import { boolean, customType, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp } from "drizzle-orm/pg-core";

const at = (name: string) => timestamp(name, { withTimezone: true });

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Leer bei Clerk, dort liegt sie */
  email: text("email").unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  /** Adresse des Profilbilds, meist /avatar/… */
  image: text("image"),
  username: text("username").unique(),
  displayUsername: text("display_username"),
  bio: text("bio"),
  color: text("color").default("#8080F7").notNull(),
  /** Kürzel wie „DE“. Leer, solange niemand gewählt hat, dann gilt ein Vorschlag. */
  country: text("country"),
  /** Schwebende Reaktionen anderer anzeigen */
  showReactions: boolean("show_reactions").default(true).notNull(),
  /** Zustimmung zu Nutzungsbedingungen und Datenschutzerklärung. Leer bei Konten von davor. */
  termsAcceptedAt: at("terms_accepted_at"),
  /** Wann das Willkommens-Popup geschlossen wurde. Leer, solange es noch kommen soll */
  welcomedAt: at("welcomed_at"),
  /** Rolle im Team von TeleJam, gilt auf der ganzen Plattform. Leer bei allen anderen */
  role: text("role").$type<StaffRole>(),
  /** Vom Team gesperrt, nicht nur im Chat eines Hosts. Ob die Sperre noch gilt, sagt isBlocked. */
  blockedAt: at("blocked_at"),
  /** Leer = dauerhaft */
  blockedUntil: at("blocked_until"),
  blockedReason: text("blocked_reason"),
  createdAt: at("created_at").defaultNow().notNull(),
  updatedAt: at("updated_at").defaultNow().notNull(),
});

const bytea = customType<{ data: Uint8Array }>({ dataType: () => "bytea" });

/** Profilbilder, getrennt vom Konto, damit nicht jede Abfrage sie mitlädt */
export const avatars = pgTable("avatars", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  data: bytea("data").notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: at("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: at("created_at").defaultNow().notNull(),
    updatedAt: at("updated_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index().on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: at("access_token_expires_at"),
    refreshTokenExpiresAt: at("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: at("created_at").defaultNow().notNull(),
    updatedAt: at("updated_at").defaultNow().notNull(),
  },
  (t) => [index().on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: at("expires_at").notNull(),
    createdAt: at("created_at").defaultNow().notNull(),
    updatedAt: at("updated_at").defaultNow().notNull(),
  },
  (t) => [index().on(t.identifier)],
);

export const films = pgTable("films", {
  id: serial("id").primaryKey(),
  tmdbId: integer("tmdb_id").unique(),
  title: text("title").notNull(),
  originalTitle: text("original_title"),
  year: integer("year"),
  overview: text("overview"),
  runtime: integer("runtime"),
  genres: text("genres").array().default([]).notNull(),
  poster: text("poster"),
  backdrop: text("backdrop"),
  trailer: text("trailer"),
  /** Letzter Abruf bei TMDB, leer bei Filmen aus der Zeit davor */
  refreshedAt: at("refreshed_at").$defaultFn(() => new Date()),
});

/** Einmal gefundene Netflix- und Prime-Links, damit sie nie wieder gesucht werden müssen. */
export const filmLinks = pgTable(
  "film_links",
  {
    filmId: integer("film_id")
      .notNull()
      .references(() => films.id, { onDelete: "cascade" }),
    provider: text("provider").$type<Provider>().notNull(),
    url: text("url").notNull(),
    source: text("source").$type<"wikidata" | "host">().notNull(),
  },
  (t) => [primaryKey({ columns: [t.filmId, t.provider] })],
);

/** Länder, in denen ein Film im Abo oder kostenlos läuft. Ein Zwischenspeicher für die Angaben von TMDB. */
export const filmOffers = pgTable("film_offers", {
  tmdbId: integer("tmdb_id").primaryKey(),
  netflix: text("netflix").array().notNull(),
  prime: text("prime").array().notNull(),
  /** Kostenlose Filme von Netzkino, die es auf YouTube gibt */
  youtube: text("youtube").array().default([]).notNull(),
  checkedAt: at("checked_at").notNull(),
});

export const watchSessions = pgTable(
  "watch_sessions",
  {
    id: text("id").primaryKey(),
    hostId: text("host_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** null, wenn die Session ein beliebiges YouTube-Video zeigt. Es kommt nie in den Filmkatalog. */
    filmId: integer("film_id").references(() => films.id),
    provider: text("provider").$type<Provider>().notNull(),
    url: text("url"),
    /** YouTube erlaubt das Video nur auf der eigenen Seite. Es öffnet sich dann mit dem Plugin statt in der Lobby. */
    onYoutube: boolean("on_youtube").default(false).notNull(),
    title: text("title").notNull(),
    description: text("description"),
    tags: text("tags").array().default([]).notNull(),
    /** Taucht in keiner Liste auf. Der Link mit der zufälligen Kennung ist die Einladung. */
    isPrivate: boolean("is_private").default(false).notNull(),
    startsAt: at("starts_at").notNull(),
    startedAt: at("started_at"),
    endedAt: at("ended_at"),
    /** Zuletzt vor dem Start in der Lobby gesehen. Solange der Host da ist, verfällt der Jam nicht. */
    hostSeenAt: at("host_seen_at"),
    playback: jsonb("playback").$type<Playback>(),
    /** Wer neben dem Host mitreden darf, damit das einen Neustart übersteht */
    guests: text("guests").array().default([]).notNull(),
    createdAt: at("created_at").defaultNow().notNull(),
  },
  (t) => [index().on(t.startsAt), index().on(t.hostId)],
);

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => watchSessions.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    /** Von Host oder Mod entfernt. Im Chat weg, für die Moderation noch nachlesbar. */
    deletedAt: at("deleted_at"),
    createdAt: at("created_at").defaultNow().notNull(),
  },
  (t) => [index().on(t.sessionId, t.createdAt), index().on(t.userId)],
);

export const follows = pgTable(
  "follows",
  {
    followerId: text("follower_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    hostId: text("host_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Leer bei allen, die schon vor dieser Spalte folgten. */
    createdAt: at("created_at").default(sql`now()`),
  },
  (t) => [primaryKey({ columns: [t.followerId, t.hostId] })],
);

/** Mods gelten für den ganzen Kanal eines Hosts, also auch für alle künftigen Sessions. */
export const channelMods = pgTable(
  "channel_mods",
  {
    hostId: text("host_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: at("created_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.hostId, t.userId] }), index().on(t.userId)],
);

export const channelBans = pgTable(
  "channel_bans",
  {
    hostId: text("host_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    byId: text("by_id").references(() => user.id, { onDelete: "set null" }),
    /** Leer = dauerhaft */
    until: at("until"),
    reason: text("reason"),
    createdAt: at("created_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.hostId, t.userId] })],
);

export const channelModes = pgTable("channel_modes", {
  hostId: text("host_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  slow: integer("slow").default(0).notNull(),
  followersOnly: boolean("followers_only").default(false).notNull(),
  /** Anti-Spoiler in Sekunden */
  delay: integer("delay").default(0).notNull(),
});

/** Verlauf der Moderation, damit der Host sieht, was seine Mods tun. */
export const modLog = pgTable(
  "mod_log",
  {
    id: serial("id").primaryKey(),
    hostId: text("host_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    byId: text("by_id").references(() => user.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    action: text("action").$type<"delete" | "ban" | "unban" | "mod" | "unmod" | "clear">().notNull(),
    /** Dauer einer Sperre, leer = dauerhaft */
    minutes: integer("minutes"),
    /** Grund der Sperre oder Text der gelöschten Nachricht */
    detail: text("detail"),
    createdAt: at("created_at").defaultNow().notNull(),
  },
  (t) => [index().on(t.hostId, t.createdAt)],
);

export const reminders = pgTable(
  "reminders",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => watchSessions.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sessionId] })],
);

/** Verbundene Discord-Konten, verschlüsselt (siehe discord/vault.ts). Zugangsschlüssel von Discord speichern wir nicht. */
export const discordLinks = pgTable("discord_links", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  discordId: text("discord_id").notNull().unique(),
  discordName: text("discord_name").notNull(),
  createdAt: at("created_at").defaultNow().notNull(),
});

/** Kanäle, die unser Bot angelegt hat. Nur diese darf er auch wieder löschen. */
export const discordChannels = pgTable("discord_channels", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  kind: text("kind").$type<"category" | "foyer" | "room">().notNull(),
  /** Jam zum Raum. Ohne Verknüpfung, damit der Bot auch Räume gelöschter Jams noch findet. */
  sessionId: text("session_id"),
});

/** Räume des Dauerkinos. Konto und Jam haben dieselbe Kennung wie der Raum. */
export const cinemas = pgTable("cinemas", {
  id: text("id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  position: integer("position").notNull(),
  active: boolean("active").default(true).notNull(),
  /** Ausgewählte Pausenbilder */
  breaks: text("breaks").array().default([]).notNull(),
  /** Zuletzt begonnener Film. Ohne Verknüpfung, weil er nicht mehr im Programm stehen muss */
  currentId: integer("current_id"),
  /** Wann dieser Film zu Ende ist */
  endsAt: at("ends_at"),
  /** Hier geht es weiter, falls der letzte Film nicht mehr im Programm steht. */
  cursor: integer("cursor").default(0).notNull(),
  /** Angekündigter Film. Nur gesetzt, solange Pause ist */
  nextId: integer("next_id"),
});

export const cinemaFilms = pgTable(
  "cinema_films",
  {
    id: serial("id").primaryKey(),
    cinemaId: text("cinema_id")
      .notNull()
      .references(() => cinemas.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /** Kennung des Videos bei YouTube */
    video: text("video").notNull(),
    seconds: integer("seconds").notNull(),
    filmId: integer("film_id")
      .notNull()
      .references(() => films.id),
    /** Warum das Video bei der letzten Prüfung nicht ging. Solche Filme werden übersprungen. */
    problem: text("problem"),
  },
  (t) => [index().on(t.cinemaId, t.position)],
);

/** Was das Team plattformweit tut. Eingriffe in einzelnen Chats stehen in mod_log. */
export const staffLog = pgTable(
  "staff_log",
  {
    id: serial("id").primaryKey(),
    byId: text("by_id").references(() => user.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").$type<"block" | "unblock" | "role" | "end" | "report" | "cinema">().notNull(),
    detail: text("detail").notNull(),
    createdAt: at("created_at").defaultNow().notNull(),
  },
  (t) => [index().on(t.userId)],
);

/** Meldungen an die Betreiber. Löscht jemand sein Konto, bleibt die Meldung ohne Bezug zur Person. */
export const reports = pgTable(
  "reports",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").$type<"user" | "session">().notNull(),
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
    /** Freiwillige Angabe von Leuten ohne Konto */
    email: text("email"),
    /** Gemeldete Person, bei Sessions der Host */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    sessionId: text("session_id").references(() => watchSessions.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    category: text("category").$type<ReportCategory>().notNull(),
    detail: text("detail").notNull(),
    /** Stand des Inhalts bei der Meldung */
    evidence: text("evidence").notNull(),
    decision: text("decision").$type<ReportDecision>(),
    /** Begründung, sichtbar für beide Seiten */
    note: text("note"),
    createdAt: at("created_at").defaultNow().notNull(),
    closedAt: at("closed_at"),
  },
  (t) => [index().on(t.reporterId), index().on(t.userId)],
);

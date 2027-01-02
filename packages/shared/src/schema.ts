import { z } from "zod";
import { DELAYS, REACTIONS, playerStates } from "./protocol";

/** Prüft auf dem Server, was Browser und Plugin schicken. Eigene Datei, damit zod nicht im Plugin landet. */
const id = z.string().min(1).max(64);
const position = z.number().finite().min(0).max(86_400);

export const clientMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello"), token: z.string().max(4096), client: z.enum(["web", "ext"]) }),
  z.object({ type: z.literal("ping"), t: z.number() }),
  z.object({ type: z.literal("chat"), text: z.string().trim().min(1).max(400) }),
  z.object({ type: z.literal("chat.delete"), id }),
  z.object({ type: z.literal("user.card"), userId: id }),
  z.object({
    type: z.literal("mod.ban"),
    userId: id,
    minutes: z.number().int().min(1).max(31 * 1440).nullable(),
    reason: z.string().trim().max(200).optional(),
  }),
  z.object({ type: z.literal("mod.unban"), userId: id }),
  z.object({ type: z.literal("mod.clear") }),
  z.object({
    type: z.literal("mod.modes"),
    slow: z.number().int().min(0).max(300),
    followersOnly: z.boolean(),
    delay: z.number().refine((n) => DELAYS.includes(n)),
  }),
  z.object({ type: z.literal("host.mod"), userId: id, mod: z.boolean() }),
  /** Zum Mitreden einladen, oder Anfrage und Rederecht zurücknehmen */
  z.object({ type: z.literal("host.guest"), userId: id, guest: z.boolean() }),
  /** Anfrage annehmen, oder ablehnen und aufhören */
  z.object({ type: z.literal("guest.speak"), speak: z.boolean() }),
  z.object({ type: z.literal("reaction"), emoji: z.enum(REACTIONS) }),
  z.object({ type: z.literal("player"), state: z.enum(playerStates) }),
  z.object({ type: z.literal("host.start"), delay: z.number().int().min(3).max(60) }),
  z.object({
    type: z.literal("host.playback"),
    playing: z.boolean(),
    position,
    at: z.number(),
    /** Regelmäßige Meldung statt bewusster Aktion */
    beat: z.boolean().optional(),
  }),
  z.object({ type: z.literal("host.control"), playing: z.boolean() }),
  z.object({ type: z.literal("host.content"), url: z.string().max(2000), onYoutube: z.boolean().optional() }),
  z.object({ type: z.literal("host.live"), audio: z.boolean(), video: z.boolean() }),
  z.object({ type: z.literal("host.end") }),
  z.object({ type: z.literal("rtc.want") }),
  z.object({ type: z.literal("rtc.leave") }),
  z.object({ type: z.literal("rtc.signal"), to: id, data: z.unknown() }),
]);

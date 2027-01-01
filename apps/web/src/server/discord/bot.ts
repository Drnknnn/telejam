import { ChannelType, Client, Events, GatewayIntentBits, PermissionFlagsBits as P, type Guild, OverwriteType, type OverwriteResolvable } from "discord.js";
import { and, eq, not } from "drizzle-orm";
import { getDb } from "../db";
import type { RoomHub } from "../rooms";
import { discordChannels, discordLinks, user } from "../schema";
import { unseal } from "./vault";
import { blocked } from "../staff";
import { DiscordRooms, type DiscordServer } from "./rooms";

interface Keys {
  botToken: string;
  guildId: string;
  origin: string;
}

const SILENT = [P.Speak, P.SendMessages, P.ReadMessageHistory, P.AddReactions, P.Stream, P.UseSoundboard, P.UseEmbeddedActivities];
/** Rechte verteilen kann der Bot nur, soweit er sie selbst hat. Deshalb stehen auch die verbotenen hier. */
export const BOT_PERMISSIONS = [P.ViewChannel, P.Connect, P.MoveMembers, P.ManageChannels, P.ManageRoles, P.CreateInstantInvite, ...SILENT];

/** Was Host und Gäste im Raum dürfen */
const SPEAKER = [P.ViewChannel, P.Connect, P.Speak];

/** Discord nimmt höchstens so viele Kanäle je Kategorie. */
const CATEGORY_SIZE = 50;

const loadLinks = async () => {
  const rows = await getDb()
    .select({ userId: discordLinks.userId, discordId: discordLinks.discordId })
    .from(discordLinks)
    .innerJoin(user, eq(user.id, discordLinks.userId))
    .where(not(blocked()!));
  return new Map(
    rows.flatMap(({ userId, discordId }): [string, string][] => {
      const id = unseal(discordId);
      return id ? [[userId, id]] : [];
    }),
  );
};

/** Legt an, was fehlt, und merkt sich jede Kennung. Fremde Kanäle fasst der Bot nie an. */
async function prepare(guild: Guild) {
  const db = getDb();
  const known = await db.select().from(discordChannels).where(eq(discordChannels.guildId, guild.id));
  const channels = await guild.channels.fetch();
  const existing = known.filter((c) => channels.has(c.id));
  for (const { id } of known) if (!channels.has(id)) await db.delete(discordChannels).where(eq(discordChannels.id, id));

  const ensure = async (kind: "category" | "foyer", create: () => Promise<{ id: string }>) => {
    const found = existing.find((c) => c.kind === kind);
    if (found) return found.id;
    const { id } = await create();
    await db.insert(discordChannels).values({ id, guildId: guild.id, kind });
    return id;
  };
  const category = await ensure("category", () => guild.channels.create({ name: "TeleJam", type: ChannelType.GuildCategory }));
  const foyer = await ensure("foyer", () =>
    guild.channels.create({
      name: "Foyer",
      type: ChannelType.GuildVoice,
      parent: category,
      permissionOverwrites: [{ id: guild.id, allow: [P.ViewChannel, P.Connect], deny: SILENT }],
    }),
  );
  const rooms = existing.flatMap((c) => (c.kind === "room" && c.sessionId ? [{ sessionId: c.sessionId, channel: c.id }] : []));
  return { category, foyer, rooms };
}

function serverFor(guild: Guild, category: string, foyer: string, origin: string): DiscordServer {
  const me = guild.client.user.id;
  return {
    foyer,
    url: `${origin}/channels/${guild.id}/${foyer}`,
    voiceOf: (id) => guild.voiceStates.cache.get(id)?.channelId ?? null,
    occupants: (channel) => [...guild.voiceStates.cache.values()].filter((v) => v.channelId === channel).map((v) => v.id),
    move: (id, channel) => guild.members.edit(id, { channel }),
    isSilenced: (id) => Boolean(guild.voiceStates.cache.get(id)?.suppress),
    async openRoom(sessionId, name, speakers) {
      // Unsichtbar für alle: Hinein kommt nur, wen der Bot verschiebt. Das hält auch private Jams privat.
      const permissionOverwrites: OverwriteResolvable[] = [
        { id: guild.id, deny: [P.ViewChannel, P.Connect, ...SILENT] },
        { id: me, type: OverwriteType.Member, allow: [P.ViewChannel, P.Connect, P.MoveMembers, P.ManageChannels] },
        ...speakers.map((id) => ({ id, type: OverwriteType.Member, allow: SPEAKER })),
      ];
      const full = guild.channels.cache.filter((c) => c.parentId === category).size >= CATEGORY_SIZE;
      const parent = full ? undefined : category;
      const channel = await guild.channels.create({ name: name.slice(0, 100), type: ChannelType.GuildVoice, parent, permissionOverwrites });
      await getDb().insert(discordChannels).values({ id: channel.id, guildId: guild.id, kind: "room", sessionId });
      return channel.id;
    },
    async setSpeakers(channelId, speakers) {
      const channel = await guild.channels.fetch(channelId);
      if (!channel || channel.isThread()) throw new Error("Den Raum gibt es nicht mehr");
      const rights = channel.permissionOverwrites;
      const known = [...rights.cache.values()].filter((o) => o.type === OverwriteType.Member && o.id !== me).map((o) => o.id);
      // Erst entziehen: Wer nicht mehr reden soll, verstummt auch dann, wenn danach etwas schiefgeht.
      for (const id of known) if (!speakers.includes(id)) await rights.delete(id);
      for (const id of speakers)
        if (!known.includes(id)) await rights.create(id, { ViewChannel: true, Connect: true, Speak: true }, { type: OverwriteType.Member });
    },
    async closeRoom(channel) {
      const ours = and(eq(discordChannels.id, channel), eq(discordChannels.kind, "room"));
      const [row] = await getDb().select().from(discordChannels).where(ours);
      if (!row) return;
      await guild.channels.delete(channel).catch((error: { code?: number }) => {
        if (error.code !== 10003) throw error; // 10003: schon von Hand gelöscht
      });
      await getDb().delete(discordChannels).where(ours);
    },
  };
}

export async function startDiscord(hub: RoomHub, { botToken, guildId, origin }: Keys) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates], rest: { api: `${origin}/api` } });
  client.on(Events.Error, (error) => console.warn(`Discord: ${error.message}`));
  const ready = new Promise<void>((resolve) => client.once(Events.ClientReady, () => resolve()));
  await client.login(botToken);
  await ready;

  const guild = client.guilds.cache.get(guildId);
  if (!guild) throw new Error("Der Bot ist nicht auf dem Server aus DISCORD_GUILD_ID. Lade ihn zuerst ein, siehe docs/DISCORD.md");
  const missing = (await guild.members.fetchMe()).permissions.missing(BOT_PERMISSIONS);
  if (missing.length) throw new Error(`Dem Bot fehlen Rechte: ${missing.join(", ")}`);

  const { category, foyer, rooms } = await prepare(guild);
  const discord = new DiscordRooms(hub, serverFor(guild, category, foyer, origin));
  discord.adopt(rooms);
  // Auch regelmäßig: Plätze laufen ab, Sperren enden, und Konten ändern sich an anderer Stelle.
  const refresh = async () => {
    discord.setLinks(await loadLinks());
    await discord.sync();
  };
  await refresh();
  hub.observer = discord;
  client.on(Events.VoiceStateUpdate, () => discord.changed());
  setInterval(() => void refresh().catch((error: Error) => console.warn(`Discord: ${error.message}`)), 5000).unref();
  console.log(`Discord: bereit auf „${guild.name}“`);
}

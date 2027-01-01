/**
 * Ein kleines Discord für den Test: Anmeldung, Kanäle, Verschieben und die Verbindung des Bots.
 * Es prüft wie das echte, ob der Bot ein Recht hat und ob jemand schon in einem Sprachkanal ist.
 */
import { createServer } from "node:http";
import { WebSocketServer } from "ws";

export const DISCORD = { port: 3999, origin: "http://localhost:3999", guild: "900000000000000001", bot: "900000000000000002", token: "test-bot" };
const { guild, bot, origin } = DISCORD;
const ROLE = "900000000000000003";
const ALL = String((1n << 50n) - 1n & ~8n); // alles außer Administrator
const SPEAK = 1n << 21n, SEND = 1n << 11n, VIEW = 1n << 10n, HISTORY = 1n << 16n;

export function startDiscordMock() {
  let next = 910000000000000000n;
  const id = () => String(++next);
  const channels = new Map();
  const voice = new Map();
  /** Wie beim echten gilt ein geändertes Rederecht hier im schlechtesten Fall erst nach dem nächsten Betreten. */
  const silenced = new Set();
  const members = new Set([bot]);
  const codes = new Map();
  const tokens = new Map();
  const people = new Map();
  const sockets = new Set();
  const deleted = [];
  let revoked = 0;
  let seq = 0;

  // Fremder Kanal, den es vorher schon gab. Der Bot darf ihn nie anfassen.
  const foreign = id();
  channels.set(foreign, { id: foreign, type: 2, name: "Stammtisch", guild_id: guild, position: 0, permission_overwrites: [], parent_id: null, bitrate: 64000, user_limit: 0 });

  const userOf = (uid) => ({ id: uid, username: people.get(uid) ?? "TeleJam-Bot", global_name: people.get(uid) ?? null, discriminator: "0", avatar: null, bot: uid === bot });
  const memberOf = (uid) => ({ user: userOf(uid), roles: uid === bot ? [ROLE] : [], joined_at: new Date().toISOString(), deaf: false, mute: false, flags: 0, pending: false });
  const role = (rid, name, permissions) => ({ id: rid, name, permissions, position: rid === guild ? 0 : 1, color: 0, colors: { primary_color: 0 }, hoist: false, managed: false, mentionable: false, flags: 0 });
  const stateOf = (uid) => ({ guild_id: guild, user_id: uid, channel_id: voice.get(uid) ?? null, session_id: `s${uid}`, member: memberOf(uid), deaf: false, mute: false, self_deaf: false, self_mute: false, self_video: false, suppress: silenced.has(uid), request_to_speak_timestamp: null });
  const fullGuild = () => ({ id: guild, name: "TeleJam Test", owner_id: "1", roles: [role(guild, "@everyone", "0"), role(ROLE, "Bot", ALL)], channels: [...channels.values()], members: [memberOf(bot)], voice_states: [...voice.keys()].map(stateOf), emojis: [], stickers: [], features: [], threads: [], presences: [], stage_instances: [], guild_scheduled_events: [], soundboard_sounds: [], member_count: members.size, joined_at: new Date().toISOString(), large: false, unavailable: false, premium_tier: 0, verification_level: 0, nsfw_level: 0, default_message_notifications: 0, explicit_content_filter: 0, mfa_level: 0, system_channel_flags: 0, preferred_locale: "de", afk_timeout: 300 });
  const emit = (t, d) => {
    const text = JSON.stringify({ op: 0, t, d, s: ++seq });
    for (const ws of sockets) ws.send(text);
  };
  const enter = (uid, channel) => {
    if (channel) voice.set(uid, channel);
    else voice.delete(uid);
    if (channel && !allows(channels.get(channel), uid, SPEAK)) silenced.add(uid);
    else silenced.delete(uid);
    emit("VOICE_STATE_UPDATE", stateOf(uid));
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, origin);
    let raw = "";
    for await (const part of req) raw += part;
    const reply = (status, body) => {
      res.writeHead(status, body === undefined ? {} : { "Content-Type": "application/json" });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    const refuse = (status, code, message) => reply(status, { code, message });
    const path = url.pathname.replace("/api/v10", "");
    const auth = req.headers.authorization ?? "";

    if (path === "/oauth2/authorize") {
      // Jeder Testbrowser hat seine eigene Adresse und damit sein eigenes Konto.
      const name = `discord-${req.headers["x-forwarded-for"] ?? "fremd"}`;
      let uid = [...people].find(([, n]) => n === name)?.[0];
      if (!uid) people.set((uid = id()), name);
      const code = id();
      codes.set(code, { uid, redirect: url.searchParams.get("redirect_uri"), scope: url.searchParams.get("scope") });
      const back = new URL(url.searchParams.get("redirect_uri"));
      back.search = new URLSearchParams({ code, state: url.searchParams.get("state") });
      res.writeHead(302, { Location: back.href });
      return res.end();
    }
    if (path.startsWith("/channels/") && req.method === "GET" && !url.pathname.startsWith("/api")) {
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end("<h1>Foyer</h1>");
    }
    if (path === "/oauth2/token") {
      const form = new URLSearchParams(raw);
      const grant = codes.get(form.get("code"));
      codes.delete(form.get("code"));
      if (!grant || grant.redirect !== form.get("redirect_uri") || !auth.startsWith("Basic ")) return refuse(400, 0, "invalid_grant");
      const token = id();
      tokens.set(token, grant);
      return reply(200, { access_token: token, token_type: "Bearer", scope: grant.scope });
    }
    if (path === "/oauth2/token/revoke") {
      if (tokens.delete(new URLSearchParams(raw).get("token"))) revoked++;
      return reply(200, {});
    }
    if (path === "/users/@me" && auth.startsWith("Bearer ")) {
      const grant = tokens.get(auth.slice(7));
      return grant ? reply(200, userOf(grant.uid)) : refuse(401, 0, "Unauthorized");
    }
    if (auth !== `Bot ${DISCORD.token}`) return refuse(401, 0, "Unauthorized");
    const body = raw ? JSON.parse(raw) : {};
    if (path === "/gateway/bot") return reply(200, { url: `ws://localhost:${DISCORD.port}`, shards: 1, session_start_limit: { total: 1000, remaining: 1000, reset_after: 0, max_concurrency: 1 } });

    const member = path.match(/^\/guilds\/\d+\/members\/(\d+|@me)$/)?.[1]?.replace("@me", bot);
    if (member && req.method === "GET") return reply(200, memberOf(member));
    if (member && req.method === "PUT") {
      const grant = tokens.get(body.access_token);
      if (grant?.uid !== member || !grant.scope.includes("guilds.join")) return refuse(403, 50025, "Invalid OAuth2 access token");
      members.add(member);
      return reply(201, memberOf(member));
    }
    if (member && req.method === "PATCH") {
      if (!voice.has(member)) return refuse(400, 40032, "Target user is not connected to voice.");
      if (body.channel_id && !channels.has(body.channel_id)) return refuse(404, 10003, "Unknown Channel");
      enter(member, body.channel_id);
      return reply(200, memberOf(member));
    }
    if (path === `/guilds/${guild}/channels` && req.method === "GET") return reply(200, [...channels.values()]);
    if (path === `/guilds/${guild}/channels` && req.method === "POST") {
      const granted = (body.permission_overwrites ?? []).reduce((all, o) => all | BigInt(o.allow ?? 0) | BigInt(o.deny ?? 0), 0n);
      if (granted & ~BigInt(ALL)) return refuse(403, 50013, "Missing Permissions");
      const channel = { id: id(), guild_id: guild, position: channels.size, parent_id: null, bitrate: 64000, user_limit: 0, ...body };
      channels.set(channel.id, channel);
      emit("CHANNEL_CREATE", channel);
      return reply(201, channel);
    }
    const [, target, person] = path.match(/^\/channels\/(\d+)\/permissions\/(\d+)$/) ?? [];
    if (channels.has(target) && ["PUT", "DELETE"].includes(req.method)) {
      const edited = channels.get(target);
      edited.permission_overwrites = (edited.permission_overwrites ?? []).filter((o) => o.id !== person);
      if (req.method === "PUT") edited.permission_overwrites.push({ id: person, type: body.type, allow: body.allow ?? "0", deny: body.deny ?? "0" });
      emit("CHANNEL_UPDATE", edited);
      return reply(204);
    }
    const channel = channels.get(path.match(/^\/channels\/(\d+)$/)?.[1]);
    if (channel && req.method === "GET") return reply(200, channel);
    if (channel && req.method === "DELETE") {
      channels.delete(channel.id);
      deleted.push(channel.id);
      for (const [uid, c] of voice) if (c === channel.id) enter(uid, null);
      emit("CHANNEL_DELETE", channel);
      return reply(200, channel);
    }
    return refuse(404, 10003, "Unknown Channel");
  });

  new WebSocketServer({ server }).on("connection", (ws) => {
    ws.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 30_000 } }));
    ws.on("message", (raw) => {
      const { op, d } = JSON.parse(raw);
      if (op === 1) return ws.send(JSON.stringify({ op: 11 }));
      if (op !== 2) return;
      if (d.token !== DISCORD.token) return ws.close(4004);
      sockets.add(ws);
      const send = (t, data) => ws.send(JSON.stringify({ op: 0, t, s: ++seq, d: data }));
      send("READY", { v: 10, user: userOf(bot), guilds: [{ id: guild, unavailable: true }], session_id: "test", resume_gateway_url: `ws://localhost:${DISCORD.port}`, application: { id: bot, flags: 0 } });
      send("GUILD_CREATE", fullGuild());
    });
    ws.on("close", () => sockets.delete(ws));
  });

  const allows = (channel, uid, right) => {
    const rules = channel.permission_overwrites ?? [];
    const [all, own] = [rules.find((o) => o.id === guild), rules.find((o) => o.id === uid)];
    if (BigInt(own?.allow ?? 0) & right) return true;
    return !(BigInt(own?.deny ?? 0) & right) && !(BigInt(all?.deny ?? 0) & right);
  };
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(DISCORD.port, () =>
      resolve({
        foreign,
        person: (address) => [...people].find(([, n]) => n === `discord-${address}`)?.[0],
        isMember: (uid) => members.has(uid),
        foyer: () => [...channels.values()].find((c) => c.name === "Foyer"),
        room: (name) => [...channels.values()].find((c) => c.name === name),
        /** Hört man die Person gerade wirklich? */
        audible: (uid) => voice.has(uid) && !silenced.has(uid),
        where: (uid) => channels.get(voice.get(uid))?.name ?? null,
        /** Was die Person im Kanal darf */
        rights: (channel, uid) => ({ speak: allows(channel, uid, SPEAK), write: allows(channel, uid, SEND), see: allows(channel, uid, VIEW), read: allows(channel, uid, HISTORY) }),
        enter,
        deleted,
        openTokens: () => tokens.size,
        revoked: () => revoked,
        close: () => (sockets.forEach((s) => s.terminate()), server.closeAllConnections(), server.close()),
      }),
    );
  });
}

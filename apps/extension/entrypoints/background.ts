import {
  EMPTY_ROOM,
  RoomSocket,
  parseFilmLink,
  reduceRoom,
  type PlayerState,
  type RoomState,
  type ServerMessage,
} from "@flickmates/shared";
import { APP_ORIGIN, WS_URL, appPages } from "@/lib/config";
import type { BridgeMessage, FromBackground, PortName, ToBackground } from "@/lib/messages";

type Port = ReturnType<typeof browser.runtime.connect>;
interface Joined {
  sessionId: string;
  token: string;
}

export default defineBackground(() => {
  // In Firefox läuft das Plugin als Manifest V2: Dort gelten die Seitenrechte ab der Installation, und der
  // Hintergrund schläft nicht ein. Das Symbol in der Leiste heißt da noch anders.
  const button = browser.action ?? browser.browserAction;
  let socket: RoomSocket | null = null;
  let joined: Joined | null = null;
  let state: RoomState = EMPTY_ROOM;
  let player: PlayerState = "none";
  let filmTab: number | null = null;
  /** Session, deren Film aufgehen soll, sobald die Verbindung zu ihr steht. */
  let wanted: string | null = null;
  let opening = false;
  const ports = new Map<Port, { name: PortName; tab: number | null; url: string }>();

  const snapshot = (attached: boolean): FromBackground => ({
    kind: "state",
    state,
    offset: socket?.clock.offset ?? 0,
    attached,
    player,
  });
  const post = (port: Port, message: FromBackground) => port.postMessage(message);
  const receives = (info: { name: PortName; tab: number | null }) => info.name !== "film" || info.tab === filmTab;
  const broadcast = (message: FromBackground) => {
    for (const [port, info] of ports) if (receives(info)) post(port, message);
  };
  const remember = () => browser.storage.session.set({ filmTab });

  function setPlayer(next: PlayerState) {
    if (player === next) return;
    player = next;
    socket?.send({ type: "player", state: next });
    broadcast({ kind: "player", player: next });
  }

  /** Ab jetzt steuert das Plugin diesen Tab und zeigt dort die Sidebar. */
  function attach(tab: number) {
    if (filmTab === tab) return;
    detach();
    filmTab = tab;
    void remember();
    setPlayer("loading");
    for (const [port, info] of ports) if (info.name === "film" && info.tab === tab) post(port, snapshot(true));
  }

  function detach() {
    for (const [port, info] of ports) if (info.name === "film" && info.tab === filmTab) post(port, { kind: "idle" });
    filmTab = null;
    void remember();
    setPlayer("none");
  }

  /**
   * Nur auf Wunsch: per Knopf oder weil eine offene Lobby den Start gemeldet hat.
   * Das Plugin entscheidet das nie selbst, sonst ginge der Film auch auf, wenn die Lobby längst zu ist.
   */
  async function openFilm(sessionId = state.room?.sessionId ?? joined?.sessionId) {
    const { room } = state;
    if (!room || room.sessionId !== sessionId) {
      wanted = sessionId ?? null;
      return;
    }
    wanted = null;
    if (!room.url || opening) return;
    opening = true;
    await showFilm(room.url).finally(() => (opening = false));
  }

  async function showFilm(url: string) {
    if (filmTab !== null) {
      const tab = await browser.tabs.update(filmTab, { active: true }).catch(() => null);
      if (tab) {
        if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true }).catch(() => {});
        return;
      }
    }
    const tab = await browser.tabs.create({ url, active: true });
    if (tab.id !== undefined) attach(tab.id);
  }

  /** Steht in einem Tab schon genau dieser Film, wird er übernommen statt ein neuer geöffnet. */
  function adopt() {
    if (filmTab !== null || !state.room?.url) return;
    const wanted = parseFilmLink(state.room.url)?.contentId;
    if (!wanted) return;
    for (const info of ports.values())
      if (info.name === "film" && info.tab !== null && parseFilmLink(info.url)?.contentId === wanted)
        return attach(info.tab);
  }

  function receive(message: ServerMessage) {
    state = reduceRoom(state, message);
    broadcast(message.type === "welcome" ? snapshot(true) : { kind: "message", message });

    if (message.type === "welcome") {
      socket?.send({ type: "player", state: player });
      adopt();
      if (wanted === message.room.sessionId) void openFilm();
    }
    if (message.type === "content") adopt();
    if (message.type === "ended" || message.type === "denied") {
      void browser.storage.local.remove("joined");
      joined = null;
      socket = null;
      void button.setBadgeText({ text: "" });
    }
  }

  function connect(next: Joined) {
    socket?.close();
    joined = next;
    state = EMPTY_ROOM;
    void button.setBadgeText({ text: "●" });
    void button.setBadgeBackgroundColor({ color: "#8181f8" });
    const current: RoomSocket = new RoomSocket({
      url: WS_URL,
      client: "ext",
      token: async () => {
        // Ist der Server gerade weg, fällt es schon hier auf. Einen gescheiterten WebSocket listet Chrome als Fehler des Plugins.
        const health = await fetch(`${APP_ORIGIN}/api/health`, { cache: "no-store" });
        if (!health.ok) throw new Error("Server nicht bereit");
        return next.token;
      },
      onMessage: (message) => current === socket && receive(message),
      onConnection: (connection) => {
        if (current !== socket) return;
        state = { ...state, connection };
        broadcast(snapshot(true));
      },
      onClock: (offset) => current === socket && broadcast({ kind: "offset", offset }),
    });
    socket = current;
  }

  async function join(next: Joined) {
    if (joined?.sessionId === next.sessionId && socket) {
      joined = next;
      return browser.storage.local.set({ joined: next });
    }
    detach();
    if (wanted !== next.sessionId) wanted = null;
    await browser.storage.local.set({ joined: next });
    connect(next);
  }

  async function leave() {
    detach();
    socket?.close();
    socket = null;
    joined = null;
    wanted = null;
    state = EMPTY_ROOM;
    await browser.storage.local.remove("joined");
    await button.setBadgeText({ text: "" });
    broadcast({ kind: "idle" });
  }

  // Nach einem Neustart des Service Workers dort weitermachen, wo er aufgehört hat.
  const ready = (async () => {
    const [local, session] = await Promise.all([
      browser.storage.local.get("joined"),
      browser.storage.session.get("filmTab"),
    ]);
    filmTab = (session.filmTab as number | undefined) ?? null;
    if (filmTab !== null) player = "loading";
    if (local.joined) connect(local.joined as Joined);
  })();

  /**
   * Chrome startet Skripte nur in neu geladenen Seiten. Offene TeleJam-Tabs wüssten sonst nichts vom Plugin.
   * Läuft einmal je Installieren, Aktualisieren oder Einschalten, denn dabei leert Chrome den Speicher der Sitzung.
   */
  void (async () => {
    if ((await browser.storage.session.get("greeted")).greeted) return;
    await browser.storage.session.set({ greeted: true });
    for (const { id } of await browser.tabs.query({ url: appPages(import.meta.env.BROWSER) })) {
      if (id === undefined) continue;
      await browser.tabs
        .sendMessage(id, "ping") // Antwortet jemand, läuft das Skript dort schon.
        .catch(() => browser.scripting.executeScript({ target: { tabId: id }, files: ["/content-scripts/bridge.js"] }))
        .catch(() => {});
    }
  })();

  browser.alarms.create("wake", { periodInMinutes: 1 });
  browser.alarms.onAlarm.addListener(() => {});

  browser.runtime.onMessage.addListener((message: BridgeMessage, sender) => {
    if (sender.id !== browser.runtime.id || !sender.url || new URL(sender.url).origin !== APP_ORIGIN) return;
    void ready.then(() =>
      message.kind === "join"
        ? join({ sessionId: message.sessionId, token: message.token })
        : message.kind === "openFilm"
          ? openFilm(message.sessionId)
          : leave(),
    );
  });

  browser.runtime.onConnect.addListener((port) => {
    const info = { name: port.name as PortName, tab: port.sender?.tab?.id ?? null, url: port.sender?.url ?? "" };
    ports.set(port, info);
    port.onDisconnect.addListener(() => ports.delete(port));
    port.onMessage.addListener((message: ToBackground) => void ready.then(() => handle(message, info)));
    void ready.then(() => {
      if (!ports.has(port)) return;
      if (!joined && !state.over) return post(port, { kind: "idle" });
      if (receives(info)) post(port, snapshot(true));
      else adopt();
    });
  });

  function handle(message: ToBackground, info: { name: PortName; tab: number | null; url: string }) {
    switch (message.kind) {
      case "send":
        if (receives(info)) socket?.send(message.message);
        return;
      case "place": {
        info.url = message.url;
        const { room, you } = state;
        // Fehlt der Link noch, liefert ihn der Host, indem er den Film einfach öffnet.
        if (message.watching && room && !room.url && room.hostId === you && parseFilmLink(message.url)?.provider === room.provider)
          socket?.send({ type: "host.content", url: message.url });
        return adopt();
      }
      case "player":
        if (info.tab === filmTab) setPlayer(message.player);
        return;
      case "resync":
      case "toggle":
        for (const [port, other] of ports) if (other.name === "film" && other.tab === filmTab) post(port, message);
        return;
      case "openFilm":
        return void openFilm();
      case "loadFilm":
        if (filmTab !== null && state.room?.url)
          void browser.tabs.update(filmTab, { url: state.room.url }).catch(() => {});
        return;
      case "leave":
        return void leave();
    }
  }

  browser.tabs.onRemoved.addListener((tab) => void ready.then(() => tab === filmTab && detach()));
});

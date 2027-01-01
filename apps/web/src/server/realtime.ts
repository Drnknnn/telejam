import { clientMessage } from "@flickmates/shared/schema";
import { eq } from "drizzle-orm";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { isBlocked } from "@/lib/roles";
import { roomUser } from "./avatars";
import { getDb } from "./db";
import { startDemoSimulation } from "./demo-simulation";
import { demoEnabled } from "./env";
import { RoomHub, type Room } from "./rooms";
import { user } from "./schema";
import { dbStore, setHub } from "./store";
import { verifyRoomToken } from "./token";

export function createRealtime() {
  const hub = new RoomHub(dbStore);
  setHub(hub);
  if (demoEnabled()) startDemoSimulation(hub);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  wss.on("connection", (ws) => serve(ws, hub));

  // Verbindungen aussortieren, die ohne Abschied verschwunden sind.
  const alive = new WeakSet<WebSocket>();
  wss.on("connection", (ws) => {
    alive.add(ws);
    ws.on("message", () => alive.add(ws));
    ws.on("pong", () => alive.add(ws));
  });
  setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.delete(ws)) ws.terminate();
      else ws.ping();
    }
  }, 30_000).unref();

  const upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) =>
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  return { hub, upgrade };
}

function serve(ws: WebSocket, hub: RoomHub) {
  const conn = crypto.randomUUID();
  let room: Room | null = null;
  let greeted = false;
  const helloTimeout = setTimeout(() => ws.close(), 10_000);
  const send = (message: unknown) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(message));

  ws.on("message", async (raw) => {
    try {
      const parsed = clientMessage.safeParse(JSON.parse(String(raw)));
      if (!parsed.success) return;
      const message = parsed.data;

      if (message.type !== "hello") {
        await room?.handle(conn, message);
        return;
      }
      if (greeted) return;
      greeted = true;
      clearTimeout(helloTimeout);

      const claims = await verifyRoomToken(message.token);
      const [who] = claims ? await getDb().select().from(user).where(eq(user.id, claims.userId)) : [];
      const target = claims && who && !isBlocked(who) ? await hub.open(claims.sessionId) : null;
      if (!who || !target) {
        send({ type: "denied", reason: "Dieser Jam ist nicht mehr offen." });
        return ws.close();
      }
      if (ws.readyState !== ws.OPEN) return;
      room = target;
      room.join({
        id: conn,
        client: message.client,
        user: roomUser(who),
        showReactions: who.showReactions,
        send,
        close: () => ws.close(),
      });
    } catch (error) {
      console.error("WebSocket-Nachricht fehlgeschlagen:", error);
    }
  });
  ws.on("close", () => {
    clearTimeout(helloTimeout);
    room?.leave(conn);
  });
  ws.on("error", () => ws.terminate());
}

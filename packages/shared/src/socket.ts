import type { ClientKind, ClientMessage, ServerMessage } from "./protocol";
import { ServerClock } from "./sync";

export type Connection = "connecting" | "open" | "closed";

interface Options {
  url: string;
  client: ClientKind;
  /** Wird bei jedem Verbindungsaufbau gefragt, damit abgelaufene Tokens erneuert werden. */
  token: () => string | Promise<string>;
  onMessage: (message: ServerMessage) => void;
  onConnection?: (state: Connection) => void;
  onClock?: (offset: number) => void;
}

/** WebSocket mit Uhrenabgleich und automatischer Wiederverbindung. */
export class RoomSocket {
  readonly clock = new ServerClock();
  private ws: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;
  private stopped = false;

  constructor(private options: Options) {
    // Erst nach dem Konstruktor, sonst laufen Rückrufe, bevor der Aufrufer das Objekt kennt.
    queueMicrotask(() => void this.connect());
  }

  send(message: ClientMessage): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(message));
    return true;
  }

  close() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    this.ws?.close();
  }

  private async connect() {
    if (this.stopped) return;
    this.options.onConnection?.("connecting");
    let token: string;
    try {
      token = await this.options.token();
    } catch {
      return this.retry();
    }
    if (this.stopped) return;
    const ws = new WebSocket(this.options.url);
    this.ws = ws;
    ws.onopen = () => this.send({ type: "hello", token, client: this.options.client });
    ws.onmessage = (event) => {
      const message = JSON.parse(String(event.data)) as ServerMessage;
      if (message.type === "pong") {
        this.clock.add(message.t, message.now, Date.now());
        this.options.onClock?.(this.clock.offset);
        return;
      }
      if (message.type === "welcome") {
        this.attempts = 0;
        const now = Date.now();
        this.clock.add(now, message.now, now);
        this.startPings();
        this.options.onConnection?.("open");
      }
      if (message.type === "ended" || message.type === "denied") this.stopped = true;
      this.options.onMessage(message);
    };
    ws.onclose = () => {
      clearInterval(this.pingTimer);
      this.options.onConnection?.("closed");
      this.retry();
    };
  }

  private startPings() {
    const ping = () => this.send({ type: "ping", t: Date.now() });
    for (const delay of [0, 300, 800, 1500]) setTimeout(ping, delay);
    clearInterval(this.pingTimer);
    // Unter 30 s, damit Chrome den Service Worker des Plugins nicht beendet.
    this.pingTimer = setInterval(ping, 15_000);
  }

  private retry() {
    if (this.stopped) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => void this.connect(), Math.min(15_000, 500 * 2 ** this.attempts++));
  }
}

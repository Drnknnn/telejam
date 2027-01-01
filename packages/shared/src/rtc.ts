import type { ClientMessage } from "./protocol";

type Send = (message: ClientMessage) => unknown;
type Signal = { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit | null };

const VIDEO_BITRATE = 300_000;

function applySignal(pc: RTCPeerConnection, queue: RTCIceCandidateInit[], signal: Signal) {
  if (signal.description) {
    return pc.setRemoteDescription(signal.description).then(async () => {
      for (const candidate of queue.splice(0)) await pc.addIceCandidate(candidate);
    });
  }
  if (!signal.candidate) return Promise.resolve();
  if (!pc.remoteDescription) {
    queue.push(signal.candidate);
    return Promise.resolve();
  }
  return pc.addIceCandidate(signal.candidate);
}

/** Host-Seite: eine Direktverbindung je Zuschauer. Spuren lassen sich ohne Neuaushandlung tauschen. */
export class Broadcaster {
  private peers = new Map<string, { pc: RTCPeerConnection; queue: RTCIceCandidateInit[] }>();
  private tracks: { audio: MediaStreamTrack | null; video: MediaStreamTrack | null } = { audio: null, video: null };

  constructor(
    private send: Send,
    private iceServers: RTCIceServer[],
  ) {}

  setTrack(kind: "audio" | "video", track: MediaStreamTrack | null) {
    this.tracks[kind] = track;
    for (const { pc } of this.peers.values()) {
      const index = kind === "audio" ? 0 : 1;
      void pc.getTransceivers()[index]?.sender.replaceTrack(track);
    }
  }

  async add(viewer: string) {
    this.remove(viewer);
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.peers.set(viewer, { pc, queue: [] });
    pc.onicecandidate = (e) =>
      e.candidate && this.send({ type: "rtc.signal", to: viewer, data: { candidate: e.candidate.toJSON() } });
    pc.onconnectionstatechange = () => pc.connectionState === "failed" && this.remove(viewer);

    const audio = pc.addTransceiver("audio", { direction: "sendonly" });
    const video = pc.addTransceiver("video", {
      direction: "sendonly",
      sendEncodings: [{ maxBitrate: VIDEO_BITRATE }],
    });
    await audio.sender.replaceTrack(this.tracks.audio);
    await video.sender.replaceTrack(this.tracks.video);
    await pc.setLocalDescription();
    this.send({ type: "rtc.signal", to: viewer, data: { description: pc.localDescription!.toJSON() } });
  }

  signal(from: string, data: unknown) {
    const peer = this.peers.get(from);
    if (peer) applySignal(peer.pc, peer.queue, data as Signal).catch(() => this.remove(from));
  }

  remove(viewer: string) {
    this.peers.get(viewer)?.pc.close();
    this.peers.delete(viewer);
  }

  close() {
    for (const viewer of [...this.peers.keys()]) this.remove(viewer);
  }
}

/** Zuschauer-Seite: empfängt Ton und Bild des Hosts. */
export class Receiver {
  readonly stream = new MediaStream();
  private pc: RTCPeerConnection | null = null;
  private queue: RTCIceCandidateInit[] = [];
  private retry: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private send: Send,
    private iceServers: RTCIceServer[],
  ) {
    this.send({ type: "rtc.want" });
  }

  async signal(from: string, data: unknown) {
    const signal = data as Signal;
    if (signal.description?.type === "offer") {
      this.reset();
      const pc = new RTCPeerConnection({ iceServers: this.iceServers });
      this.pc = pc;
      pc.ontrack = (e) => this.stream.addTrack(e.track);
      pc.onicecandidate = (e) =>
        e.candidate && this.send({ type: "rtc.signal", to: from, data: { candidate: e.candidate.toJSON() } });
      pc.onconnectionstatechange = () => {
        if (pc.connectionState !== "failed") return;
        clearTimeout(this.retry);
        this.retry = setTimeout(() => this.send({ type: "rtc.want" }), 2000);
      };
      await applySignal(pc, this.queue, signal);
      await pc.setLocalDescription();
      this.send({ type: "rtc.signal", to: from, data: { description: pc.localDescription!.toJSON() } });
    } else if (this.pc) {
      await applySignal(this.pc, this.queue, signal);
    } else if (signal.candidate) {
      this.queue.push(signal.candidate);
    }
  }

  private reset() {
    this.pc?.close();
    this.pc = null;
    for (const track of this.stream.getTracks()) this.stream.removeTrack(track);
  }

  close() {
    clearTimeout(this.retry);
    this.reset();
    this.send({ type: "rtc.leave" });
  }
}

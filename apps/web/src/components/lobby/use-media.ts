"use client";

import { Broadcaster, Receiver } from "@flickmates/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomHandle } from "./use-room";

type Kind = "audio" | "video";

const CONSTRAINTS: Record<Kind, MediaStreamConstraints> = {
  audio: { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } },
  video: { video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24, max: 30 } } },
};

/** Mikro und Webcam des Hosts. */
export function useBroadcast({ state, send, subscribe }: RoomHandle, enabled: boolean) {
  const [tracks, setTracks] = useState<Record<Kind, MediaStreamTrack | null>>({ audio: null, video: null });
  const [preview, setPreview] = useState<MediaStream | null>(null);
  const [error, setError] = useState("");
  const broadcaster = useRef<Broadcaster | null>(null);
  const latest = useRef(tracks);
  latest.current = tracks;
  const ice = state.room?.ice;
  const { conn } = state;

  useEffect(() => {
    if (!enabled || !conn || !ice) return;
    const current = new Broadcaster(send, ice);
    broadcaster.current = current;
    current.setTrack("audio", latest.current.audio);
    current.setTrack("video", latest.current.video);
    const unsubscribe = subscribe((m) => {
      if (m.type === "rtc.want") void current.add(m.from);
      else if (m.type === "rtc.leave") current.remove(m.from);
      else if (m.type === "rtc.signal") current.signal(m.from, m.data);
    });
    return () => {
      unsubscribe();
      current.close();
      broadcaster.current = null;
    };
  }, [enabled, conn, ice, send, subscribe]);

  // Auch nach einem Verbindungsabbruch wieder anmelden, daher hängt der Effekt an conn.
  const announced = useRef(false);
  useEffect(() => {
    if (!enabled || !conn) return;
    const live = { audio: Boolean(tracks.audio), video: Boolean(tracks.video) };
    if (live.audio || live.video || announced.current) send({ type: "host.live", ...live });
    announced.current = live.audio || live.video;
  }, [enabled, conn, tracks, send]);

  useEffect(
    () => () => {
      latest.current.audio?.stop();
      latest.current.video?.stop();
    },
    [],
  );

  const toggle = useCallback(async (kind: Kind) => {
    setError("");
    const apply = (track: MediaStreamTrack | null) => {
      broadcaster.current?.setTrack(kind, track);
      setTracks((t) => ({ ...t, [kind]: track }));
      if (kind === "video") setPreview(track ? new MediaStream([track]) : null);
    };
    const current = latest.current[kind];
    if (current) {
      current.stop();
      return apply(null);
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS[kind]);
      const track = stream.getTracks()[0]!;
      track.onended = () => apply(null);
      apply(track);
    } catch (e) {
      const device = kind === "audio" ? "Mikro" : "Webcam";
      const denied = e instanceof DOMException && e.name === "NotAllowedError";
      setError(denied ? `${device} ist im Browser gesperrt. Erlaube den Zugriff über das Symbol in der Adressleiste.` : `${device} wurde nicht gefunden.`);
    }
  }, []);

  return { audio: Boolean(tracks.audio), video: Boolean(tracks.video), preview, error, toggle };
}

/** Empfang beim Zuschauer. Ruht, sobald die Sidebar im Film-Tab übernimmt, sonst käme der Ton doppelt. */
export function useReceiver({ state, send, subscribe }: RoomHandle, enabled: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const source = state.room?.live.conn;
  const ice = state.room?.ice;
  const { conn } = state;

  useEffect(() => {
    if (!enabled || !source || !conn || !ice) return;
    const receiver = new Receiver(send, ice);
    setStream(receiver.stream);
    const unsubscribe = subscribe((m) => {
      if (m.type === "rtc.signal") receiver.signal(m.from, m.data).catch(console.error);
    });
    return () => {
      unsubscribe();
      receiver.close();
      setStream(null);
    };
  }, [enabled, source, conn, ice, send, subscribe]);

  return stream;
}

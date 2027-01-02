"use client";

import { Check, Copy, Ellipsis, Mail, Share2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  canNativeShare,
  EmailShareButton,
  FacebookIcon,
  FacebookShareButton,
  NativeShareButton,
  TelegramIcon,
  TelegramShareButton,
  ThreadsIcon,
  ThreadsShareButton,
  WhatsappIcon,
  WhatsappShareButton,
  XIcon,
  XShareButton,
} from "react-share";
import { JUST_CREATED } from "@/lib/share";

interface Props {
  sessionId: string;
  film: string;
  isPrivate: boolean;
  className?: string;
}

/** Öffnet das Teilen-Menü. Direkt nach dem Anlegen einer Session geht es von selbst auf. */
export function ShareButton({ sessionId, film, isPrivate, className = "btn-quiet" }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [created, setCreated] = useState(false);
  const [copied, setCopied] = useState(false);

  function open() {
    setUrl(`${location.origin}/s/${sessionId}`);
    dialog.current?.showModal();
  }

  useEffect(() => {
    if (!new URLSearchParams(location.search).has(JUST_CREATED)) return;
    // Sonst ginge das Menü bei jedem Neuladen wieder auf.
    history.replaceState(null, "", location.pathname);
    setCreated(true);
    open();
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Kein Zugriff auf die Zwischenablage: markieren, damit der Link von Hand kopiert werden kann.
      field.current?.select();
    }
  }

  const text = `Heute Jam? Schau mit mir „${film}“ auf TeleJam:`;
  const item = "flex! w-full flex-col items-center gap-2 rounded-lg p-2! text-sm! font-medium hover:bg-line!";
  const icon = "grid size-12 place-items-center rounded-full text-white";

  return (
    <>
      <button type="button" onClick={open} aria-haspopup="dialog" className={`btn ${className}`}>
        <Share2 className="size-4" /> Teilen
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="share-title"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        onClose={() => setCreated(false)}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-line bg-raised text-text shadow-2xl backdrop:bg-black/70"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="share-title" className="display text-3xl">
                {created ? "Dein Jam ist angelegt" : "Jam teilen"}
              </h2>
              <p className="mt-2 text-sm text-muted">
                {isPrivate
                  ? "Nur wer den Link hat, findet diesen Jam."
                  : created
                    ? "Lade jetzt Leute ein, damit du nicht allein schaust."
                    : "Lade Leute ein, mit euch zu schauen."}
              </p>
            </div>
            <button type="button" aria-label="Schließen" onClick={() => dialog.current?.close()} className="-mt-1 -mr-1 cursor-pointer rounded-lg p-2 text-muted hover:bg-line hover:text-text">
              <X className="size-5" />
            </button>
          </div>
          {url && (
            <>
              <ul className="mt-5 grid grid-cols-3 gap-1 sm:grid-cols-4">
                <li>
                  <WhatsappShareButton url={url} message={text} separator=" " className={item}>
                    <span className={`${icon} bg-[#25d366]`}>
                      <WhatsappIcon size={26} />
                    </span>
                    WhatsApp
                  </WhatsappShareButton>
                </li>
                <li>
                  <TelegramShareButton url={url} text={text} className={item}>
                    <span className={`${icon} bg-[#26a5e4]`}>
                      <TelegramIcon size={26} />
                    </span>
                    Telegram
                  </TelegramShareButton>
                </li>
                <li>
                  <EmailShareButton url={url} subject={`Einladung: ${film} auf TeleJam`} body={text} className={item}>
                    <span className={`${icon} bg-violet`}>
                      <Mail className="size-6" />
                    </span>
                    E-Mail
                  </EmailShareButton>
                </li>
                {/* Öffentliche Netzwerke passen nicht zu einer Session, die niemand finden soll. */}
                {!isPrivate && (
                  <>
                    <li>
                      <FacebookShareButton url={url} className={item}>
                        <span className={`${icon} bg-[#0866ff]`}>
                          <FacebookIcon size={26} />
                        </span>
                        Facebook
                      </FacebookShareButton>
                    </li>
                    <li>
                      <XShareButton url={url} text={text} className={item}>
                        <span className={`${icon} bg-black`}>
                          <XIcon size={24} />
                        </span>
                        X
                      </XShareButton>
                    </li>
                    <li>
                      <ThreadsShareButton url={url} text={text} className={item}>
                        <span className={`${icon} bg-black`}>
                          <ThreadsIcon size={26} />
                        </span>
                        Threads
                      </ThreadsShareButton>
                    </li>
                  </>
                )}
                {/* Menü des Geräts. Nur so geht es zu Instagram, das für Webseiten keinen eigenen Weg anbietet. */}
                {canNativeShare({ url }) && (
                  <li>
                    <NativeShareButton url={url} text={text} title={`${film} auf TeleJam`} className={item}>
                      <span className={`${icon} bg-ink`}>
                        <Ellipsis className="size-6" />
                      </span>
                      Mehr
                    </NativeShareButton>
                  </li>
                )}
              </ul>
              <div className="mt-5 flex gap-2">
                <input ref={field} readOnly value={url} aria-label="Link zum Jam" onFocus={(e) => e.target.select()} className="field min-w-0 text-sm" />
                <button type="button" onClick={copy} className="btn btn-primary">
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                  <span aria-live="polite">{copied ? "Kopiert" : "Kopieren"}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

"use client";

import { PROVIDER_NAMES, parseFilmLink, playsInLobby, type Provider } from "@flickmates/shared";
import { ChevronDown, ExternalLink, Info, Loader2, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { checkVideoAction, createSessionAction, findLinkAction, searchFilmsAction, setCountryAction } from "@/app/actions";
import { isStreaming, type CountryOption } from "@/lib/countries";
import { availableOn, byOffer } from "@/lib/offers";
import { localDate, PRIME_TIME, proposedDate } from "@/lib/proposed-start";
import { JUST_CREATED } from "@/lib/share";
import { MAX_TAGS } from "@/lib/tags";
import { VIDEO_LABEL, videoCover } from "@/lib/video";
import type { FilmHit } from "@/server/films";
import { EmbedCheck } from "./embed-check";
import { FilmArt } from "./film-art";
import { FilmAssign } from "./film-assign";
import { FilmHitButton, ProviderDialog } from "./film-hit";
import { ProviderLogo } from "./provider-logo";

const MIN_TITLE = 3;
const MAX_TITLE = 80;

const PLACEHOLDER: Record<Provider, string> = {
  netflix: "https://www.netflix.com/title/…",
  prime: "https://www.amazon.de/gp/video/detail/…",
  youtube: "https://www.youtube.com/watch?v=…",
  demo: "",
};

interface Props {
  demo: boolean;
  initialCountry: string;
  /** Von der Startseite mitgebrachter Film */
  initialFilm: FilmHit | null;
  countries: CountryOption[];
  /** Stichworte zur Auswahl */
  choices: readonly string[];
}

export function CreateForm({ demo, initialCountry, initialFilm, countries, choices }: Props) {
  const router = useRouter();
  const providers: Provider[] = demo ? ["netflix", "prime", "youtube", "demo"] : ["netflix", "prime", "youtube"];
  const [country, setCountry] = useState(initialCountry);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<FilmHit[] | null>(null);
  const [film, setFilm] = useState<FilmHit | null>(null);
  /** Eingeschaltete Dienste. Nur was dort läuft, lässt sich wählen. */
  const [active, setActive] = useState<Provider[]>(["netflix", "prime"]);
  /** Eingefügtes YouTube-Video. Der Host kann ihm einen Film zuordnen, er steht dann in film. */
  const [video, setVideo] = useState<{ url: string; title: string | null; onYoutube: boolean } | null>(null);
  /** Ergebnis des Players für ein YouTube-Video */
  const [checked, setChecked] = useState<{ id: string; onYoutube: boolean } | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [videoProblem, setVideoProblem] = useState("");
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState<Provider | null>(null);
  /** Film, für den gerade nach dem Dienst gefragt wird */
  const [asking, setAsking] = useState<FilmHit | null>(null);
  const [url, setUrl] = useState("");
  const [lookup, setLookup] = useState<"idle" | "busy" | "found" | "missing">("idle");
  const [when, setWhen] = useState<"now" | "later">("later");
  const [isPrivate, setIsPrivate] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [dates, setDates] = useState({ today: "", proposed: "" });
  const request = useRef(0);
  /** Zuletzt vorgeschlagener Titel. Einen selbst geschriebenen überschreiben wir nicht. */
  const suggested = useRef("");

  function suggestTitle(text: string) {
    const next = text.slice(0, MAX_TITLE).trim();
    if (next.length < MIN_TITLE) return;
    const before = suggested.current;
    suggested.current = next;
    setTitle((t) => (!t || t === before ? next : t));
  }

  useEffect(() => {
    const now = new Date();
    setDates({ today: localDate(now), proposed: proposedDate(now) });
  }, []);

  useEffect(() => {
    const id = ++request.current;
    setVideoProblem("");
    if (query.trim().length < 2) return setHits(null);
    if (parseFilmLink(query)?.provider === "youtube") {
      setHits(null);
      checkVideoAction(query)
        .catch(() => ({ ok: false, error: "YouTube antwortet gerade nicht." }) as const)
        .then((result) => {
          if (id !== request.current) return;
          if (!result.ok) return setVideoProblem(result.error);
          setVideo(result);
          setProvider(null);
          setQuery("");
          suggestTitle(result.title ?? "");
        });
      return;
    }
    const timer = setTimeout(async () => {
      const result = await searchFilmsAction(query);
      if (id !== request.current) return;
      if (result.ok) setHits(result.hits);
      else setError(result.error);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, country]);

  useEffect(() => {
    setUrl("");
    if (!film || !provider || !isStreaming(provider)) return setLookup("idle");
    let current = true;
    setLookup("busy");
    findLinkAction({ tmdbId: film.tmdbId, filmId: film.filmId }, provider)
      .catch(() => ({ url: null }))
      .then((result) => {
        if (!current) return;
        setUrl(result.url ?? "");
        setLookup(result.url ? "found" : "missing");
      });
    return () => {
      current = false;
    };
  }, [film, provider]);

  const youtubeLink = video?.url ?? (provider === "youtube" ? url : "");
  const youtubeId = (youtubeLink && parseFilmLink(youtubeLink)?.provider === "youtube" && parseFilmLink(youtubeLink)?.contentId) || null;
  const checking = youtubeId !== null && !video?.onYoutube && checked?.id !== youtubeId;
  const onYoutube = youtubeId !== null && (Boolean(video?.onYoutube) || (checked?.id === youtubeId && checked.onYoutube));

  const wrongLink = Boolean(url) && parseFilmLink(url)?.provider !== provider;

  async function changeCountry(code: string) {
    const result = await setCountryAction(code);
    if (!result.ok) return setError(result.error);
    // Die Angaben am gewählten Film gelten für das alte Land.
    searchAgain();
    setCountry(code);
  }

  function searchAgain() {
    if (!film) return;
    setQuery(film.title);
    setFilm(null);
  }

  function toggle(p: Provider, on: boolean) {
    setActive(providers.filter((x) => (x === p ? on : active.includes(x))));
    if (!on && p === provider) searchAgain();
  }

  function choose(hit: FilmHit, p: Provider) {
    setFilm(hit);
    setProvider(p);
    suggestTitle(hit.title);
    setQuery("");
    setAsking(null);
  }

  function assign(hit: FilmHit | null) {
    setFilm(hit);
    setAssigning(false);
    suggestTitle(hit?.title ?? video?.title ?? "");
  }

  function reset() {
    setVideo(null);
    setFilm(null);
    setAssigning(false);
  }

  function pick(hit: FilmHit) {
    const [only, ...more] = availableOn(hit.offers, active);
    if (only && !more.length) choose(hit, only);
    else setAsking(hit);
  }

  useEffect(() => {
    if (!initialFilm) return;
    if (availableOn(initialFilm.offers, active).length) pick(initialFilm);
    // Läuft er nirgends, zeigt die Suche ihn gesperrt und daneben ähnliche Titel.
    else setQuery(initialFilm.title);
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!video && (!film || !provider)) return setError("Bitte wähle zuerst einen Film oder füge einen YouTube-Link ein.");
    const startsAt = when === "now" ? new Date() : new Date(`${form.get("date")}T${form.get("time")}`);
    if (Number.isNaN(startsAt.getTime())) return setError("Bitte gib Datum und Uhrzeit an.");
    if (when === "later" && startsAt.getTime() < Date.now())
      return setError("Diese Uhrzeit ist schon vorbei. Wähle eine spätere oder „Sofort“.");
    setBusy(true);
    setError("");
    const result = await createSessionAction({
      film: film && { tmdbId: film.tmdbId, filmId: film.filmId },
      provider: video ? "youtube" : provider,
      url: video?.url ?? url,
      onYoutube,
      title,
      description: form.get("description"),
      startsAt: startsAt.toISOString(),
      tags,
      isPrivate,
    });
    if (result.ok) return router.push(`/s/${result.id}?${JUST_CREATED}`);
    setError(result.error);
    setBusy(false);
  }

  const chosen = Boolean(video || film);
  const linkFound = lookup === "found" && !wrongLink;
  const label = "font-semibold sm:w-32 sm:shrink-0";
  const row = "flex flex-col gap-3 py-5 sm:flex-row sm:items-center";
  const quietLink = "cursor-pointer text-muted underline hover:text-text";

  return (
    <form method="post" onSubmit={submit}>
      <ProviderDialog hit={asking} active={active} onPick={(p) => asking && choose(asking, p)} onClose={() => setAsking(null)} />

      {!chosen && (
        <>
          <div className="relative">
            <Search aria-hidden className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
            <input
              id="film"
              aria-label="Film"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              placeholder="Titel suchen oder YouTube-Link einfügen"
              autoComplete="off"
              className="field py-3.5 pl-12 text-base"
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <fieldset className="flex items-center gap-3">
              <legend className="sr-only">Eure Streamingdienste</legend>
              {providers.map((p) => (
                <label
                  key={p}
                  className="flex cursor-pointer rounded-lg opacity-35 grayscale transition hover:opacity-70 has-checked:opacity-100 has-checked:grayscale-0 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-lilac"
                >
                  <input type="checkbox" checked={active.includes(p)} onChange={(e) => toggle(p, e.target.checked)} className="sr-only" />
                  <ProviderLogo provider={p} size={36} />
                </label>
              ))}
            </fieldset>
            <select
              aria-label="Land für die Verfügbarkeit"
              value={country}
              onChange={(e) => changeCountry(e.target.value)}
              className="picker max-w-56 field-sizing-content rounded-md py-1 text-sm font-semibold text-muted hover:text-text"
            >
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          {videoProblem && (
            <p role="alert" className="mt-4 text-sm text-[#ff9ca1]">
              {videoProblem}
            </p>
          )}
          {active.length === 0 && (
            <p role="status" className="mt-4 text-sm text-muted">
              Schalte mindestens einen Dienst ein.
            </p>
          )}
          {hits && active.length > 0 && (
            <ul className="mt-8 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4">
              {byOffer(hits, active).map((hit) => (
                <li key={hit.key}>
                  <FilmHitButton hit={hit} active={active} onPick={() => pick(hit)} />
                </li>
              ))}
              {hits.length === 0 && <li className="col-span-full py-4 text-muted">Kein Film mit diesem Titel gefunden.</li>}
            </ul>
          )}
        </>
      )}

      {chosen && (
        <>
          <div className="flex items-center gap-4 sm:gap-5">
            <div className={`relative shrink-0 overflow-hidden rounded-lg ${video && !film ? "aspect-video w-32 sm:w-44" : "aspect-2/3 w-20 sm:w-24"}`}>
              {video && !film ? (
                <FilmArt film={{ title: video.title ?? VIDEO_LABEL, poster: null, backdrop: videoCover(video.url) }} kind="backdrop" sizes="176px" showTitle={false} />
              ) : (
                film && <FilmArt film={{ ...film, backdrop: null }} kind="poster" sizes="96px" showTitle={false} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-xl font-bold">
                {film ? film.title : (video?.title ?? VIDEO_LABEL)} {film && <span className="font-normal text-muted">{film.year}</span>}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <ProviderLogo provider={video ? "youtube" : provider!} size={28} />
                {video && !assigning && (
                  <button type="button" onClick={() => setAssigning(true)} className={quietLink}>
                    {film ? "Film ändern" : "Film zuordnen"}
                  </button>
                )}
                {video && film && !assigning && (
                  <button type="button" onClick={() => assign(null)} className={quietLink}>
                    Zuordnung entfernen
                  </button>
                )}
                {assigning && (
                  <button type="button" onClick={() => setAssigning(false)} className={quietLink}>
                    Abbrechen
                  </button>
                )}
                {!video && film && availableOn(film.offers, active).length > 1 && (
                  <button type="button" onClick={() => setAsking(film)} className={quietLink}>
                    Dienst ändern
                  </button>
                )}
                {linkFound && (
                  <>
                    <a href={url} target="_blank" rel="noreferrer" className={quietLink}>
                      Film prüfen
                    </a>
                    <button type="button" onClick={() => setLookup("idle")} className={quietLink}>
                      Link ändern
                    </button>
                  </>
                )}
                {lookup === "busy" && <Loader2 aria-label="Link wird gesucht" className="size-4 animate-spin text-muted" />}
              </div>
            </div>
            <button
              type="button"
              onClick={reset}
              aria-label={video ? "Anderes Video wählen" : "Anderen Film wählen"}
              className="cursor-pointer self-start p-2 text-muted hover:text-text"
            >
              <X className="size-5" />
            </button>
          </div>

          {assigning && <FilmAssign onPick={assign} onClose={() => setAssigning(false)} />}

          {!video && film && provider && provider !== "demo" && (
            <div className={linkFound || lookup === "busy" ? "hidden" : "mt-5"}>
              <div className="flex flex-wrap gap-2">
                <input
                  id="url"
                  type="url"
                  aria-label="Link zum Film"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setLookup("idle");
                  }}
                  aria-invalid={wrongLink}
                  aria-describedby="url-hint"
                  required={playsInLobby(provider)}
                  placeholder={PLACEHOLDER[provider]}
                  className="field min-w-56 flex-1 text-sm aria-invalid:border-live"
                />
                {provider === "youtube" && (
                  <a
                    href={`https://www.youtube.com/@netzkino/search?query=${encodeURIComponent(film.title)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-quiet"
                  >
                    <ExternalLink className="size-4" /> Bei YouTube suchen
                  </a>
                )}
              </div>
              <p id="url-hint" className="mt-2 text-sm text-muted">
                {wrongLink ? (
                  <span className="text-[#ff9ca1]">Das ist kein Film-Link von {PROVIDER_NAMES[provider]}.</span>
                ) : playsInLobby(provider) ? (
                  "Such den Film im Kanal von Netzkino und füge den Link hier ein."
                ) : lookup === "missing" ? (
                  "Link nicht gefunden. Füge ihn hier ein oder öffne den Film später mit dem Plugin."
                ) : (
                  "Der Link öffnet sich beim Start bei allen."
                )}
              </p>
            </div>
          )}

          {checking && <EmbedCheck key={youtubeId} video={youtubeId} onResult={(onYoutube) => setChecked({ id: youtubeId, onYoutube })} />}
          {onYoutube && (
            <div role="status" className="mt-5 flex items-start gap-3 rounded-xl bg-panel p-4">
              <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-lilac" />
              <div>
                <p>
                  <strong>Dieses Video läuft nur direkt auf YouTube.</strong> Meist liegt das an einer Altersbeschränkung.
                </p>
                <p className="mt-1 text-muted">
                  Zum Start öffnet das Plugin YouTube bei allen, mit dem Chat daneben. Jeder braucht dafür einen Computer mit dem TeleJam-Plugin
                  und bei einer Altersbeschränkung ein YouTube-Konto mit bestätigtem Alter.
                </p>
              </div>
            </div>
          )}

          <div className="mt-8 divide-y divide-line border-y border-line">
            <div className={row}>
              <label htmlFor="title" className={label}>
                Titel des Jams
              </label>
              <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={MIN_TITLE} maxLength={MAX_TITLE} className="field" />
            </div>

            <fieldset className="py-5">
              <legend className="sr-only">Wann?</legend>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <span aria-hidden className={label}>
                  Wann
                </span>
                <div className="flex flex-1 flex-wrap items-center gap-3">
                  <div className="segment">
                    <label className="choice">
                      <input type="radio" name="when" checked={when === "later"} onChange={() => setWhen("later")} className="sr-only" />
                      Termin
                    </label>
                    <label className="choice">
                      <input type="radio" name="when" checked={when === "now"} onChange={() => setWhen("now")} className="sr-only" />
                      Sofort
                    </label>
                  </div>
                  {when === "later" && (
                    <div className="flex gap-2">
                      <input name="date" type="date" aria-label="Datum" required min={dates.today} defaultValue={dates.proposed} key={dates.proposed} className="field w-auto px-3 py-2 text-sm" />
                      <input name="time" type="time" aria-label="Uhrzeit" required defaultValue={PRIME_TIME} className="field w-auto px-3 py-2 text-sm" />
                    </div>
                  )}
                </div>
              </div>
            </fieldset>

            <fieldset className="py-5">
              <legend className="sr-only">Wer darf mitjammen?</legend>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <span aria-hidden className={label}>
                  Wer
                </span>
                <div className="segment self-start">
                  <label className="choice">
                    <input type="radio" name="access" checked={!isPrivate} onChange={() => setIsPrivate(false)} className="sr-only" />
                    Alle
                  </label>
                  <label className="choice">
                    <input type="radio" name="access" checked={isPrivate} onChange={() => setIsPrivate(true)} className="sr-only" />
                    Nur mit Link
                  </label>
                </div>
              </div>
            </fieldset>

            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between py-5 font-semibold [&::-webkit-details-marker]:hidden">
                <span>
                  Beschreibung und Stichworte
                  {tags.length > 0 && <span className="ml-2 font-normal text-muted">{tags.join(", ")}</span>}
                </span>
                <ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-5 pb-6">
                <textarea name="description" aria-label="Beschreibung" placeholder="Worum geht’s?" rows={3} maxLength={1000} className="field block" />
                <fieldset>
                  <legend className="sr-only">Stichworte, bis zu {MAX_TAGS}</legend>
                  <div className="flex flex-wrap gap-2">
                    {choices.map((tag) => (
                      <label key={tag} className="choice bg-panel">
                        <input
                          type="checkbox"
                          checked={tags.includes(tag)}
                          disabled={tags.length >= MAX_TAGS && !tags.includes(tag)}
                          onChange={(e) => setTags((t) => (e.target.checked ? [...t, tag] : t.filter((x) => x !== tag)))}
                          className="sr-only"
                        />
                        {tag}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            </details>
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-live/15 px-4 py-3 text-[#ff9ca1]">
          {error}
        </p>
      )}
      {chosen && (
        <button disabled={busy || wrongLink || checking} className="btn btn-primary mt-8 px-6 py-3 text-base">
          {(busy || checking) && <Loader2 className="size-4 animate-spin" />}
          {when === "now" ? "Lobby öffnen" : "Jam planen"}
        </button>
      )}
    </form>
  );
}

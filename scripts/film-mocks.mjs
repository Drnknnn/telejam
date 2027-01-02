/** Attrappen der Film-Seiten mit den Eigenheiten, an denen Sync-Plugins üblicherweise scheitern. */
const RATE = 8000;
const SECONDS = 900;
export const wav = Buffer.alloc(44 + RATE * SECONDS, 128);
wav.write("RIFF", 0);
wav.writeUInt32LE(36 + RATE * SECONDS, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(RATE, 24);
wav.writeUInt32LE(RATE, 28);
wav.writeUInt16LE(1, 32);
wav.writeUInt16LE(8, 34);
wav.write("data", 36);
wav.writeUInt32LE(RATE * SECONDS, 40);

const page = (script) => `<!doctype html><title>Film</title>
<style>body{margin:0;background:#000;color:#fff}.watch-video{position:fixed;inset:0;display:grid;place-items:center}video{width:100%;height:80%}</style>
<div class="watch-video"><video></video><button>Vollbild</button></div>
<script>
const video = document.querySelector("video");
fetch("/mock.wav").then((r) => r.blob()).then((b) => { video.src = URL.createObjectURL(b); });
document.querySelector("button").onclick = () => document.querySelector(".watch-video").requestFullscreen();
${script}
</script>`;

async function serve(context, pattern, html, headers = {}) {
  await context.route(pattern, (route) =>
    route.request().url().endsWith("/mock.wav")
      ? route.fulfill({ body: wav, contentType: "audio/wav" })
      : route.fulfill({ body: html, contentType: "text/html", headers }),
  );
}

export const netflixPage = {
  html: page(`
let allowed = false;
const jump = (s) => { allowed = true; video.currentTime = s; };
window.mock = {
  crashed: false,
  userSeek: jump,
  nextTitle: () => { history.pushState({}, "", "/watch/99999999"); jump(0); },
};
video.addEventListener("seeking", () => { if (!allowed) window.mock.crashed = true; });
video.addEventListener("seeked", () => { allowed = false; });
const players = { "motion-billboard-1": { seek() { throw new Error("falscher Player"); } }, "watch-1": { seek: (ms) => jump(ms / 1000) } };
window.netflix = { appContext: { state: { playerApp: { getAPI: () => ({ videoPlayer: {
  getAllPlayerSessionIds: () => Object.keys(players),
  getVideoPlayerBySessionId: (id) => players[id],
} }) } } } };`),
  headers: {
    "content-security-policy":
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; media-src blob:; frame-src 'none'",
  },
};
export const mockNetflix = (context) => serve(context, "https://www.netflix.com/**", netflixPage.html, netflixPage.headers);

export const mockAmazon = (context) =>
  serve(
    context,
    "https://www.amazon.de/**",
    page(`
window.mock = {};`),
  );

/** Auf YouTube teilen sich Werbung und Film ein Videoelement, und der Player rechnet seine Größe selbst aus. */
const youtubePage = `<!doctype html><title>YouTube</title>
<style>body{margin:0;background:#0f0f0f;color:#fff}header{position:fixed;inset:0 0 auto;height:56px;background:#222;z-index:2020}
#movie_player{position:relative;width:938px;height:528px;margin-top:80px;z-index:0;background:#012}video{position:absolute}</style>
<header>YouTube</header>
<div id="movie_player"><div class="html5-video-container"><video style="width:938px;height:528px;top:-528px"></video></div></div>
<script>
const video = document.querySelector("video"), box = document.querySelector("#movie_player");
let film, src, allowed = false;
// Springen soll das Plugin nur über den Player der Seite.
box.seekTo = (seconds) => { allowed = true; video.currentTime = seconds; };
video.addEventListener("seeking", () => { if (!allowed) window.mock.crashed = true; });
video.addEventListener("seeked", () => { allowed = false; });
window.mock = {
  crashed: false,
  touched: false,
  ad(seconds) {
    film = video.currentTime;
    video.pause();
    setTimeout(() => {
      box.classList.add("ad-showing");
      video.src = src;
      video.play();
      const guard = () => { if (video.currentTime > seconds + 5) window.mock.touched = true; };
      video.addEventListener("seeked", guard);
      setTimeout(() => {
        video.removeEventListener("seeked", guard);
        box.classList.remove("ad-showing");
        video.src = src;
        box.seekTo(film);
        video.play();
      }, seconds * 1000);
    }, 60);
  },
};
fetch("/mock.wav").then((r) => r.blob()).then((b) => { src = URL.createObjectURL(b); video.src = src; });
</script>`;

/** Der eingebettete Player meldet, was YouTube bei einer Altersbeschränkung meldet. */
const refusingApi = `window.YT = { loaded: 1, Player: class {
  constructor(target, { events }) { setTimeout(() => events.onError?.({ data: 150, target: this }), 300); }
  getDuration() { return 0; }
  destroy() {}
} };
window.onYouTubeIframeAPIReady?.();`;

/** real = die Filmseite kommt wirklich von YouTube, nur die Altersbeschränkung ist nachgestellt. */
export async function mockYouTube(context, real = false) {
  if (real) await context.addCookies([{ name: "SOCS", value: "CAI", domain: ".youtube.com", path: "/" }]);
  else await serve(context, "https://www.youtube.com/**", youtubePage);
  await context.route("https://www.youtube.com/iframe_api", (route) => route.fulfill({ body: refusingApi, contentType: "text/javascript" }));
}

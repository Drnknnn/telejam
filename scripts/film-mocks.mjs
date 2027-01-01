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

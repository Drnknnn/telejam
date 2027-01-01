import { LETTER_J, numberShapes } from "@flickmates/shared";

const CSS = `
:host { all: initial; }
.stage { position: fixed; inset: 0 var(--side, 0px) 0 0; z-index: 2147483646; pointer-events: none; overflow: hidden;
  display: grid; place-items: center; font-family: system-ui, sans-serif; color: #fff; }
.count svg { display: block; height: min(46vw, 62vh); overflow: visible; filter: drop-shadow(0 0 50px #000a); }
.count svg g g { animation: hop .55s both; transform-box: fill-box; transform-origin: center bottom; }
.dim { background: #0a0a0ab3; }
button { all: unset; pointer-events: auto; cursor: pointer; background: #8181f8; color: #150038; font: 700 20px system-ui, sans-serif;
  padding: 18px 30px; border-radius: 999px; box-shadow: 0 12px 40px #000a; }
button:hover { background: #a3a3ff; } button:focus-visible { outline: 3px solid #fff; }
.unlock { position: absolute; bottom: 7%; }
.react { position: absolute; bottom: 90px; font-size: 44px; animation: rise 2.8s ease-out forwards; }
@keyframes hop { 0%, 100% { transform: none } 22% { transform: translateY(6%) scale(1.14, .82) } 52% { transform: translateY(-21%) scale(.95, 1.06) } 80% { transform: translateY(4%) scale(1.06, .94) } }
@keyframes rise { 0% { transform: scale(.6); opacity: 0 } 12% { transform: translateY(-20px) scale(1.15); opacity: 1 } 100% { transform: translateY(-320px); opacity: 0 } }
@media (prefers-reduced-motion: reduce) { .count svg g g { animation: none } .react { display: none } }
`;

function svg<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>, ...children: Node[]) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, String(value));
  el.append(...children);
  return el;
}

/** Das j der Marke, statt des Punkts die Sekunden. Als Form gezeichnet, weil fremde Seiten unsere Schrift sperren. */
function countdownJ(seconds: number) {
  const [x, y, scale] = LETTER_J.jot;
  const digits = numberShapes(seconds).map(({ d, x: at }) => svg("path", { d, transform: `translate(${at})` }));
  return svg(
    "svg",
    { viewBox: LETTER_J.viewBox, role: "img", "aria-label": `Film startet in ${seconds} Sekunden` },
    svg("path", { d: LETTER_J.d, fill: "none", stroke: "#8181f8", "stroke-width": LETTER_J.stroke, "stroke-linecap": "round" }),
    svg("g", { fill: "#fff", transform: `translate(${x} ${y}) scale(${scale})` }, svg("g", {}, ...digits)),
  );
}

/** Countdown, Start-Knopf und Reaktionen über dem Film. Shadow DOM hält das Aussehen der Seite heraus. */
export class Overlay {
  private host = document.createElement("flickmates-overlay");
  private stage = document.createElement("div");
  private center: HTMLElement | null = null;
  private shown = "";
  private unlock = document.createElement("button");

  constructor() {
    const root = this.host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = CSS;
    this.stage.className = "stage";
    this.unlock.className = "unlock";
    this.unlock.textContent = "Ton freigeben";
    this.unlock.addEventListener("click", () => this.unlock.remove());
    root.append(style, this.stage);
    document.documentElement.append(this.host);
  }

  side(width: number) {
    this.host.style.setProperty("--side", `${width}px`);
  }

  count(seconds: number) {
    if (seconds <= 0) return this.clear("count");
    // Ohne einen Klick auf der Seite darf der Browser den Film zum Start blockieren. Jetzt ist noch Zeit dafür.
    if (navigator.userActivation.hasBeenActive) this.unlock.remove();
    else if (!this.unlock.isConnected) this.stage.append(this.unlock);
    if (!this.replace(`count:${seconds}`)) return;
    this.center!.className = "count";
    this.center!.append(countdownJ(seconds));
    this.host.dataset.count = String(seconds);
  }

  button(label: string, onClick: () => void) {
    if (!this.replace(`button:${label}`)) return;
    const button = document.createElement("button");
    button.textContent = label;
    button.addEventListener("click", () => {
      this.clear("button");
      onClick();
    });
    this.center!.append(button);
    this.host.dataset.button = label;
  }

  clear(kind: "count" | "button") {
    if (!this.shown.startsWith(kind)) return;
    this.unlock.remove();
    this.reset();
  }

  react(emoji: string) {
    const el = document.createElement("span");
    el.className = "react";
    el.textContent = emoji;
    el.style.left = `${10 + Math.random() * 80}%`;
    el.addEventListener("animationend", () => el.remove());
    this.stage.append(el);
  }

  destroy() {
    this.host.remove();
  }

  private reset() {
    this.shown = "";
    this.center?.remove();
    this.center = null;
    this.stage.classList.remove("dim");
    delete this.host.dataset.count;
    delete this.host.dataset.button;
  }

  private replace(key: string): boolean {
    if (this.shown === key) return false;
    this.reset();
    this.shown = key;
    this.center = document.createElement("div");
    this.stage.append(this.center);
    this.stage.classList.add("dim");
    return true;
  }
}

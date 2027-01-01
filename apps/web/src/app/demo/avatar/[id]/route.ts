import { demoEnabled } from "@/server/env";

const GROUND = ["#5b54b5", "#b07fdc", "#3b55db", "#f28bb1", "#f99f6b", "#2f8f9d", "#8181f8", "#c8527a"];
const SKIN = ["#f6d3b8", "#e9b48e", "#c98c62", "#9a6240", "#6b422b"];
const HAIR = ["#1d1626", "#4a2c1d", "#8a4b2a", "#d9a441", "#e9e4f2", "#b5325a"];
const SHIRT = ["#150038", "#e4e4ec", "#e8323c", "#f5d565", "#1c1c1c", "#382a77"];

const STYLES = [
  (h: string) => `<path d="M24 50c0-20 11-30 26-30s26 10 26 30c-5-11-15-15-26-15s-21 4-26 15z" fill="${h}"/>`,
  (h: string) => `<path d="M22 72c-4-34 6-54 28-54s32 20 28 54h-9V48c-8 0-24-3-32-12-1 6-3 10-6 12v24z" fill="${h}"/>`,
  (h: string) => `<circle cx="50" cy="17" r="10" fill="${h}"/><path d="M25 46c0-17 10-25 25-25s25 8 25 25c-8-10-42-10-50 0z" fill="${h}"/>`,
  (h: string) => `<g fill="${h}"><circle cx="32" cy="34" r="12"/><circle cx="46" cy="26" r="13"/><circle cx="60" cy="27" r="12"/><circle cx="70" cy="37" r="10"/></g>`,
  (h: string) => `<path d="M23 42c2-18 14-24 27-24s25 6 27 24z" fill="${h}"/><rect x="18" y="39" width="44" height="6" rx="3" fill="${h}"/>`,
  () => "",
];
const EYES = '<circle cx="41" cy="52" r="3" fill="#1d1626"/><circle cx="59" cy="52" r="3" fill="#1d1626"/>';
const GLASSES = [
  EYES,
  EYES,
  `${EYES}<g fill="none" stroke="#1d1626" stroke-width="2.5"><circle cx="41" cy="52" r="8"/><circle cx="59" cy="52" r="8"/><path d="M49 52h2"/></g>`,
  // 3D-Brille, natürlich
  '<path d="M28 45h44v13H56l-6-6-6 6H28z" fill="#f4f2fa"/><path d="M32 48h14v7H32z" fill="#e8323c"/><path d="M54 48h14v7H54z" fill="#3b9ddb"/>',
];
const MOUTHS = ["M42 64q8 8 16 0", "M43 66h14", "M44 64q6 10 12 0z"];

/** Gezeichnete Gesichter für die Testdaten, aus der Kennung abgeleitet und damit immer gleich. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!demoEnabled()) return new Response(null, { status: 404 });
  let seed = [...(await params).id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const pick = <T,>(list: readonly T[]): T => {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return list[(seed >>> 8) % list.length]!;
  };
  const [ground, skin, hair] = [pick(GROUND), pick(SKIN), pick(HAIR)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${ground}"/><path d="M14 104c0-22 15-30 36-30s36 8 36 30z" fill="${pick(SHIRT)}"/><rect x="42" y="66" width="16" height="16" rx="7" fill="${skin}"/><rect x="27" y="26" width="46" height="48" rx="22" fill="${skin}"/>${pick(STYLES)(hair)}${pick(GLASSES)}<path d="${pick(MOUTHS)}" fill="none" stroke="#1d1626" stroke-width="2.5" stroke-linecap="round"/></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
}

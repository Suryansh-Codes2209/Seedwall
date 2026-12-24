import type { Generator, ParamSchema, Preset } from "./types";
import { range } from "./shared/rng";
import { mix } from "./shared/color";
import { esc, n, rect, smoothPath, svgDoc, unit } from "./shared/svg";
import { backgroundParams, type BackgroundParams } from "./shared/background";
import { freeRows } from "./shared/layout";
import { clearZonesMask, layoutText, textParams, type TextParams } from "./shared/text";

type P = TextParams & BackgroundParams & {
  bg: string;
  deep: string;
  ink: string;
  glow: string;
  scale: number;
  pulse: number;
  tentacles: number;
  length: number;
  drift: number;
  company: number;
  plankton: number;
  seed: number;
};

const params: ParamSchema<P> = {
  bg: { kind: "color", label: "Water", default: "#0a1f3d", group: "Colours", role: "bg" },
  deep: { kind: "color", label: "Deep water", default: "#03070f", group: "Colours", role: "bg" },
  ink: { kind: "color", label: "Body", default: "#cfe9ff", group: "Colours", role: "fg" },
  glow: { kind: "color", label: "Glow", default: "#ff7ab8", group: "Colours", role: "accent" },
  scale: { kind: "range", label: "Size", min: 0.4, max: 1.8, step: 0.05, default: 1, group: "Jellyfish" },
  pulse: { kind: "range", label: "Pulse", min: 0, max: 1, step: 0.05, default: 0.45, group: "Jellyfish", help: "From relaxed and flat to squeezed and tall." },
  tentacles: { kind: "range", label: "Tentacles", min: 6, max: 48, step: 2, default: 28, group: "Jellyfish" },
  length: { kind: "range", label: "Tentacle length", min: 0.4, max: 2, step: 0.05, default: 1, group: "Jellyfish" },
  drift: { kind: "range", label: "Current", min: 0, max: 1, step: 0.05, default: 0.45, group: "Jellyfish" },
  company: { kind: "range", label: "Others in the distance", min: 0, max: 8, step: 1, default: 3, group: "Water" },
  plankton: { kind: "range", label: "Plankton", min: 0, max: 200, step: 10, default: 80, group: "Water" },
  seed: { kind: "seed", label: "Seed", default: 9 },
  ...backgroundParams(),
  ...textParams({ "text.none": true, "text.line1": "Drift is a *direction*.", "text.line2": "", "text.color": "#e4f2ff", "text.position": "bottom-left", "text.font": "display", "text.size": 4.6 }),
};

const presets: Preset<P>[] = [
  { id: "midwater", title: "Midwater", params: {} },
  { id: "lantern", title: "Lantern", params: { bg: "#2a1130", deep: "#0a0410", ink: "#ffd9b8", glow: "#ff8a3c", pulse: 0.7, tentacles: 20, company: 5, seed: 21, "text.color": "#ffe9d6" } },
  { id: "ghost", title: "Ghost (OLED)", params: { bg: "#000000", deep: "#000000", ink: "#ffffff", glow: "#7fd8ff", tentacles: 36, company: 0, plankton: 40, length: 1.3, seed: 5 } },
  { id: "lagoon", title: "Lagoon", params: { bg: "#0f6f7c", deep: "#04303b", ink: "#e9fff7", glow: "#ffe07a", pulse: 0.2, tentacles: 24, company: 6, seed: 14 } },
  { id: "specimen", title: "Specimen (light)", params: { bg: "#f4f0e6", deep: "#e3dccb", ink: "#2f4858", glow: "#d9584a", tentacles: 22, company: 0, plankton: 0, drift: 0.3, seed: 33, "text.color": "#2f4858" } },
];

type Pt = [number, number];

export const medusa: Generator<P> = {
  id: "medusa",
  name: "Medusa",
  description: "A jellyfish hanging in deep water: a ribbed glass bell, four glowing rings inside it, frilled arms and long tentacles trailing off into the dark.",
  params,
  presets,
  trueBlack: { bg: ["bg", "deep"] },
  render(p, size, rng) {
    const u = unit(size);
    const portrait = size.h > size.w;
    const ink = esc(p.ink), glow = esc(p.glow);
    const sway = p.drift * (rng() < 0.5 ? -1 : 1);

    /** One jellyfish with a bell of radius W, drawn around the middle of its rim. `full` adds the fine detail. */
    const jelly = (cx: number, cy: number, W: number, tilt: number, full: boolean, opacity: number): string => {
      const H = W * (0.72 + p.pulse * 0.5), R = W * (1 - p.pulse * 0.12), lip = W * 0.2;
      const sw = Math.max(0.5, full ? 0.13 * u : 0.09 * u);
      // The bell: rib k runs from the crown to the rim, k = -1 and 1 being the two outlines.
      const rib = (k: number, t: number): Pt => {
        const a = t * 1.72;
        const front = lip * Math.sqrt(Math.max(0, 1 - k * k)) * t * t * t;
        return [k * R * Math.sin(a) ** 0.92 * (1 + 0.04 * t), -H * Math.max(0, Math.cos(Math.min(a, Math.PI / 2))) + front + (a > Math.PI / 2 ? (a - Math.PI / 2) * W * 0.5 : 0)];
      };
      const curve = (k: number, t0 = 0, t1 = 1) => Array.from({ length: 11 }, (_, i) => rib(k, t0 + ((t1 - t0) * i) / 10));
      const lappets = full ? 18 : 10;
      const rim: Pt[] = Array.from({ length: lappets * 2 + 1 }, (_, i) => {
        const [x, y] = rib(Math.sin((i / (lappets * 2) - 0.5) * Math.PI), 1);
        return [x, y + (i % 2 ? W * 0.05 * Math.cos((i / (lappets * 2) - 0.5) * Math.PI) : 0)];
      });
      const outline = smoothPath(curve(-1).reverse()) + smoothPath(curve(1), false) + smoothPath([...rim].reverse(), false) + "Z";
      const back = `M${n(-R * 1.02)} ${n(rib(-1, 1)[1])}C${n(-R * 0.6)} ${n(-lip * 0.9)} ${n(R * 0.6)} ${n(-lip * 0.9)} ${n(R * 1.02)} ${n(rib(1, 1)[1])}`;

      // Tentacles hang from the rim and lean with the current, more the further down they go.
      const trail = (x0: number, y0: number, len: number, amp: number, phase: number, freq: number, steps: number): Pt[] =>
        Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps;
          return [x0 * (1 - 0.3 * t) + sway * len * 0.42 * t * t + Math.sin(phase + t * freq) * amp * t, y0 + len * t];
        });
      const count = full ? Math.round(p.tentacles) : 9;
      const threads: string[] = [], bright: string[] = [];
      const base = rng() * 6;
      for (let i = 0; i < count; i++) {
        const k = Math.sin(((i + 0.5) / count - 0.5) * Math.PI) * 0.97;
        const [x, y] = rib(k, 1);
        const len = W * range(rng, 1.9, 3.7) * p.length;
        const d = smoothPath(trail(x, y + W * 0.03, len, W * range(rng, 0.08, 0.2), base + k * 1.6 + range(rng, -0.4, 0.4), range(rng, 5, 8), 12));
        (i % 5 === 2 ? bright : threads).push(d);
      }

      // Frilled mouth arms: a wavy ribbon whose two edges ruffle out of step.
      const arms: string[] = [], frills: string[] = [];
      for (let a = 0; a < (full ? 4 : 2); a++) {
        const x0 = (a - (full ? 1.5 : 0.5)) * W * 0.2;
        const steps = full ? 34 : 14;
        const line = trail(x0, -H * 0.12, W * range(rng, 1.7, 2.5) * p.length, W * 0.16, base + a * 1.1, 6, steps);
        const edge = (s: 1 | -1): Pt[] => line.map(([x, y], i) => {
          const t = i / steps;
          const body = W * 0.15 * Math.sin(Math.PI * Math.min(1, 0.03 + t ** 0.7)) ** 0.75;
          // Two waves that never line up make the frill look soft instead of zipped.
          const ruffle = 0.42 * Math.sin(i * (1.55 + a * 0.13) + a * 2 + s) + 0.3 * Math.sin(i * 0.71 + a * 1.7 - s * 1.4);
          return [x + s * body * (1 + ruffle), y];
        });
        arms.push(smoothPath(edge(1)) + smoothPath(edge(-1).reverse(), false) + "Z");
        if (full) frills.push(smoothPath(line));
      }

      let organs = "";
      if (full) {
        // Four horseshoe rings, seen through the bell in perspective.
        organs = [[-0.42, -0.4, 0.17], [0.42, -0.4, 0.17], [-0.15, -0.3, 0.2], [0.15, -0.52, 0.15]]
          .map(([x, y, r]) => {
            const X = x! * R, Y = y! * H, rx = r! * W, ry = rx * 0.62;
            return `<ellipse cx="${n(X)}" cy="${n(Y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${glow}" fill-opacity="0.16" stroke="${glow}" stroke-width="${n(sw * 2.4)}" stroke-opacity="0.9"/>`;
          })
          .join("");
      }
      const ribs = Array.from({ length: full ? 15 : 5 }, (_, i) => Math.sin(((i + 1) / (full ? 16 : 6) - 0.5) * Math.PI));
      const bands = full ? [0.62, 0.8, 0.92].map((t) => smoothPath(Array.from({ length: 13 }, (_, i) => rib(Math.sin((i / 12 - 0.5) * Math.PI), t)))).join("") : "";
      return (
        `<g transform="translate(${n(cx)} ${n(cy)}) rotate(${n(tilt)})"${opacity < 1 ? ` opacity="${n(opacity)}"` : ""} stroke-width="${n(sw)}">` +
        `<g transform="scale(${n(W)})"><circle cy="-0.35" r="1.9" fill="url(#md-halo)" stroke="none"/></g>` +
        `<path d="${threads.join("")}" stroke="url(#md-fade)" stroke-opacity="0.7"/>` +
        `<path d="${bright.join("")}" stroke="url(#md-glow)" stroke-width="${n(sw * 1.7)}"/>` +
        `<path d="${back}" stroke-opacity="0.4"/>` +
        `<path d="${arms.join("")}" fill="url(#md-arm)" stroke="${ink}" stroke-opacity="0.45" stroke-width="${n(sw * 0.8)}"/>` +
        (frills.length ? `<path d="${frills.join("")}" stroke="${glow}" stroke-opacity="0.6"/>` : "") +
        organs +
        `<path d="${outline}" fill="url(#md-bell)" stroke-width="${n(sw * 1.6)}"/>` +
        `<path d="${ribs.map((k) => smoothPath(curve(k, 0.1, 0.97))).join("")}${bands}" stroke-opacity="0.3" stroke-width="${n(sw * 0.8)}"/>` +
        (full ? `<path d="${smoothPath(curve(-0.8, 0.3, 0.68))}" stroke-opacity="0.75" stroke-width="${n(sw * 3.4)}"/>` : "") +
        `</g>`
      );
    };

    const text = layoutText(p, size, { padding: 0.8 });
    const free = freeRows(size.h, text.zones, size.w * 0.3, size.w * 0.7);
    const bh = Math.max(free.to - free.from, size.h * 0.3);

    const far: string[] = [];
    for (let i = 0; i < p.company; i++) {
      const side = i % 2 ? 1 : -1;
      const x = size.w * (0.5 + side * range(rng, portrait ? 0.24 : 0.2, 0.47)), y = size.h * range(rng, 0.08, 0.72);
      far.push(jelly(x, y, range(rng, 2.6, 6) * u, sway * -18 + range(rng, -10, 10), false, range(rng, 0.22, 0.5)));
    }
    const W = (portrait ? 27 : 19) * u * p.scale * Math.min(1, (bh / size.h) * 1.15);
    const hero = jelly(size.w * (0.5 - sway * 0.12), free.from + bh * (portrait ? 0.34 : 0.4), W, sway * -16, true, 1);

    const specks: string[] = [];
    for (let i = 0; i < p.plankton; i++) specks.push(`<circle cx="${n(rng() * size.w)}" cy="${n(rng() * size.h)}" r="${n((0.07 + rng() ** 4 * 0.32) * u)}" fill-opacity="${n(range(rng, 0.12, 0.6))}"/>`);

    const stop = (o: number, c: string, a = 1) => `<stop offset="${n(o)}" stop-color="${esc(c)}"${a < 1 ? ` stop-opacity="${n(a)}"` : ""}/>`;
    const reach = W * 3.4 * p.length;
    const defs =
      `<linearGradient id="md-sea" x1="0" y1="0" x2="0" y2="1">${stop(0, p.bg)}${stop(0.55, mix(p.bg, p.deep, 0.7))}${stop(1, p.deep)}</linearGradient>` +
      `<radialGradient id="md-halo" gradientUnits="userSpaceOnUse" cx="0" cy="-0.35" r="1.9">${stop(0, p.glow, 0.3)}${stop(0.45, p.glow, 0.1)}${stop(1, p.glow, 0)}</radialGradient>` +
      `<radialGradient id="md-bell" cx="0.5" cy="0.75" r="0.8">${stop(0, p.glow, 0.3)}${stop(0.5, p.ink, 0.1)}${stop(1, p.ink, 0.34)}</radialGradient>` +
      `<linearGradient id="md-arm" x1="0" y1="0" x2="0" y2="1">${stop(0, p.glow, 0.5)}${stop(0.5, p.ink, 0.2)}${stop(1, p.ink, 0.02)}</linearGradient>` +
      `<linearGradient id="md-fade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${n(reach)}">${stop(0, p.ink, 0.9)}${stop(0.5, p.ink, 0.5)}${stop(1, p.ink, 0)}</linearGradient>` +
      `<linearGradient id="md-glow" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${n(reach)}">${stop(0, p.glow)}${stop(0.5, p.glow, 0.6)}${stop(1, p.glow, 0)}</linearGradient>` +
      clearZonesMask("md-zones", size, text.zones);
    const body =
      rect(0, 0, size.w, size.h, `fill="url(#md-sea)"`) +
      `<g mask="url(#md-zones)"><g fill="${ink}">${specks.join("")}</g>` +
      `<g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">${far.join("")}${hero}</g></g>` +
      text.svg;
    return svgDoc(size, defs, body);
  },
};

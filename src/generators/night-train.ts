import type { Generator, ParamSchema, Preset } from "./types";
import { range } from "./shared/rng";
import { mix } from "./shared/color";
import { createNoise2D, fbm } from "./shared/noise";
import { esc, n, rect, svgDoc, unit } from "./shared/svg";
import { backgroundParams, type BackgroundParams } from "./shared/background";
import { freeRows } from "./shared/layout";
import { clearZonesMask, layoutText, textParams, type TextParams } from "./shared/text";

type P = TextParams & BackgroundParams & {
  bg: string;
  haze: string;
  land: string;
  moon: string;
  light: string;
  moonSize: number;
  carriages: number;
  progress: number;
  smoke: number;
  stars: number;
  seed: number;
};

const params: ParamSchema<P> = {
  bg: { kind: "color", label: "Sky", default: "#0b1430", group: "Colours", role: "bg" },
  haze: { kind: "color", label: "Horizon", default: "#3a4a7d", group: "Colours", role: "accent" },
  land: { kind: "color", label: "Land and bridge", default: "#060a18", group: "Colours", role: "bg" },
  moon: { kind: "color", label: "Moon", default: "#f3ead2", group: "Colours", role: "fg" },
  light: { kind: "color", label: "Lit windows", default: "#ffc766", group: "Colours", role: "accent" },
  moonSize: { kind: "range", label: "Moon size", min: 6, max: 40, step: 1, default: 25, group: "Scene" },
  carriages: { kind: "range", label: "Carriages", min: 1, max: 12, step: 1, default: 5, group: "Scene" },
  progress: { kind: "range", label: "Across the bridge", min: 0.2, max: 1, step: 0.01, default: 0.68, group: "Scene" },
  smoke: { kind: "range", label: "Smoke", min: 0, max: 1, step: 0.05, default: 0.6, group: "Scene" },
  stars: { kind: "range", label: "Stars", min: 0, max: 300, step: 10, default: 120, group: "Scene" },
  seed: { kind: "seed", label: "Seed", default: 6 },
  ...backgroundParams(),
  ...textParams({ "text.none": true, "text.line1": "Somewhere, a light is *on*.", "text.line2": "", "text.color": "#f3ead2", "text.position": "top-left", "text.font": "serif", "text.size": 3.8 }),
};

const presets: Preset<P>[] = [
  { id: "last-service", title: "Last service", params: {} },
  { id: "harvest-moon", title: "Harvest moon", params: { bg: "#2b1230", haze: "#d8643f", land: "#140817", moon: "#ffc27a", light: "#ffe7a3", moonSize: 31, stars: 40, carriages: 7, progress: 0.8, seed: 15, "text.color": "#ffe2c2" } },
  { id: "first-light", title: "First light (light)", params: { bg: "#a9c8d8", haze: "#f8e3cf", land: "#35506a", moon: "#fffaf0", light: "#ffd27a", moonSize: 14, stars: 0, smoke: 0.9, carriages: 4, seed: 23, "text.color": "#1f3447" } },
  { id: "winter-line", title: "Winter line", params: { bg: "#10313b", haze: "#7fb3ad", land: "#071a20", moon: "#eefaf4", light: "#ff9d5c", moonSize: 20, carriages: 3, progress: 0.55, seed: 41 } },
  { id: "blackout", title: "Blackout", params: { bg: "#000000", haze: "#15171d", land: "#000000", moon: "#e8e8e8", light: "#ffb938", moonSize: 28, stars: 60, smoke: 0.4, carriages: 6, seed: 8 } },
];

export const nightTrain: Generator<P> = {
  id: "night-train",
  name: "Night Train",
  description: "A small train with its windows lit crosses a stone viaduct in front of an enormous moon, and the whole scene repeats in the water below.",
  params,
  presets,
  trueBlack: { bg: ["bg", "land"] },
  render(p, size, rng) {
    const u = unit(size);
    const portrait = size.h > size.w;
    const text = layoutText(p, size, { padding: 0.8 });
    const noise = createNoise2D(rng);
    const land = esc(p.land), light = esc(p.light), moonC = esc(p.moon);

    const deck = size.h * (portrait ? 0.665 : 0.66);
    const water = Math.min(deck + 19 * u, size.h * 0.88);

    // The moon hangs behind the train, in whatever sky the quote and the clock leave free.
    const mx = size.w * range(rng, portrait ? 0.45 : 0.52, portrait ? 0.62 : 0.68);
    const sky = freeRows(deck, text.zones, mx - p.moonSize * u, mx + p.moonSize * u);
    const mr = Math.min(p.moonSize * u, (sky.to - sky.from) * 0.55);
    const my = Math.max(sky.from + mr * 1.05, Math.min(sky.to - mr * 0.62, deck - mr * 0.8));
    const seas = Array.from({ length: 6 }, () => {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * 0.66, r = range(rng, 0.06, 0.2);
      return `<ellipse cx="${n(mx + Math.cos(a) * d * mr)}" cy="${n(my + Math.sin(a) * d * mr)}" rx="${n(r * mr)}" ry="${n(r * mr * range(rng, 0.6, 0.95))}"/>`;
    }).join("");
    const moon =
      [2.1, 1.6, 1.25].map((k, i) => `<circle cx="${n(mx)}" cy="${n(my)}" r="${n(mr * k)}" fill="${moonC}" fill-opacity="${n(0.035 + i * 0.02)}"/>`).join("") +
      `<circle cx="${n(mx)}" cy="${n(my)}" r="${n(mr)}" fill="${moonC}"/><g fill="${esc(mix(p.moon, p.haze, 0.35))}" opacity="0.4">${seas}</g>`;

    const stars: string[] = [];
    for (let i = 0; i < p.stars; i++) {
      const x = rng() * size.w, y = rng() ** 1.3 * deck, r = (0.07 + rng() ** 4 * 0.22) * u, o = range(rng, 0.25, 0.95);
      if (Math.hypot(x - mx, y - my) > mr * 1.08) stars.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill-opacity="${n(o)}"/>`);
    }

    // Three ridges, each one nearer, darker and rougher.
    const ridges = [0, 1, 2].map((k) => {
      const base = water - (22 - k * 6.5) * u, amp = (13 - k * 2.5) * u, step = 2.2 * u;
      let d = `M0 ${n(water)}`;
      for (let x = 0; x <= size.w + step; x += step) {
        const h = Math.abs(fbm(noise, x / (46 * u) + k * 17.3, k * 5.1, 4));
        d += `L${n(x)} ${n(base - h * amp * 1.9 + amp * 0.3)}`;
      }
      return `<path d="${d}V${n(water)}Z" fill="${esc(mix(mix(p.haze, p.bg, 0.25), p.land, 0.25 + k * 0.27))}"/>`;
    }).join("");

    // The viaduct: a wall with arches cut out of it.
    const span = 12.5 * u, pier = 2.3 * u, top = 2 * u;
    const shift = -range(rng, 0, 1) * span;
    let arches = `M0 ${n(deck)}H${size.w}V${n(water)}H0Z`;
    const caps: string[] = [];
    for (let x = shift; x < size.w + span; x += span) {
      const r = (span - pier) / 2, spring = deck + top + r;
      arches += `M${n(x + pier)} ${n(water)}V${n(spring)}A${n(r)} ${n(r)} 0 0 1 ${n(x + span)} ${n(spring)}V${n(water)}Z`;
      caps.push(`M${n(x - 0.35 * u)} ${n(spring)}H${n(x + pier + 0.35 * u)}`);
    }
    const viaduct =
      `<path d="${arches}" fill="${land}" fill-rule="evenodd"/>` +
      `<path d="${caps.join("")}" stroke="${land}" stroke-width="${n(0.6 * u)}"/>` +
      `<path d="M0 ${n(deck)}H${size.w}" stroke="${esc(mix(p.land, p.moon, 0.3))}" stroke-width="${n(0.22 * u)}"/>`;

    // The train, heading right. x is the front of the engine, y the rail.
    const carL = 9.6 * u, carH = 2.7 * u, link = 0.7 * u, rail = deck - 0.15 * u;
    const nose = size.w * p.progress + (portrait ? 4 : 0) * u;
    const e = (x: number, y: number) => `${n(nose - x * u)} ${n(rail - y * u)}`;
    const engine =
      `M${e(0, 0.7)}L${e(0.7, 1.1)}L${e(0.7, 2.5)}L${e(1.4, 2.8)}V${n(rail - 4 * u)}L${e(1.15, 4.4)}H${n(nose - 2.45 * u)}L${e(2.2, 4)}V${n(rail - 2.8 * u)}H${n(nose - 3.5 * u)}` +
      `C${e(3.5, 3.6)} ${e(4.5, 3.6)} ${e(4.5, 2.8)}H${n(nose - 5.8 * u)}V${n(rail - 3.7 * u)}H${n(nose - 8.7 * u)}V${n(rail - 0.7 * u)}Z`;
    const wheels: string[] = [];
    const wheel = (x: number, r: number) => wheels.push(`<circle cx="${n(x)}" cy="${n(rail - r)}" r="${n(r)}"/>`);
    for (const x of [1.4, 7.9]) wheel(nose - x * u, 0.5 * u);
    for (const x of [3.3, 5, 6.6]) wheel(nose - x * u, 0.8 * u);
    let cars = "";
    const windows: string[] = [], shine: string[] = [];
    windows.push(rect(nose - 8 * u, rail - 3.1 * u, 1.3 * u, 1 * u, ""));
    for (let c = 0; c < p.carriages; c++) {
      const x1 = nose - 8.7 * u - link - c * (carL + link), x0 = x1 - carL;
      if (x1 < 0) break;
      const y = rail - 0.6 * u - carH, r = 0.6 * u;
      cars += `M${n(x0)} ${n(rail - 0.6 * u)}V${n(y + r)}Q${n(x0)} ${n(y)} ${n(x0 + r)} ${n(y)}H${n(x1 - r)}Q${n(x1)} ${n(y)} ${n(x1)} ${n(y + r)}V${n(rail - 0.6 * u)}ZM${n(x1)} ${n(rail - 1.2 * u)}h${n(link)}v${n(0.35 * u)}h${n(-link)}Z`;
      for (const k of [0.13, 0.22, 0.78, 0.87]) wheel(x0 + carL * k, 0.45 * u);
      const seats = 7;
      for (let i = 0; i < seats; i++) {
        const w = carL * 0.088, wx = x0 + carL * (0.07 + (i * 0.86) / (seats - 1)) - w * 0.5 + carL * 0.0;
        if (rng() < 0.14) continue; // someone has gone to sleep
        windows.push(rect(wx, y + 0.65 * u, w, 0.95 * u, ""));
        if (Math.abs(wx - mx) > mr * 0.95) shine.push(`M${n(wx + w / 2)} ${n(water + range(rng, 1, 2) * u)}v${n(range(rng, 1.5, 4.5) * u)}`);
      }
    }
    const beam = `<path d="M${e(0.4, 2.1)}L${e(-30, 5.2)}V${n(rail)}H${n(nose)}Z" fill="url(#nt-beam)"/><circle cx="${n(nose - 0.5 * u)}" cy="${n(rail - 2 * u)}" r="${n(0.42 * u)}" fill="${light}"/>`;

    // One path, so overlapping puffs merge into a single cloud that thins out towards its tail.
    const puffs: string[] = [];
    const count = Math.round(p.smoke * 34);
    const plume = 52 * u * (0.5 + p.smoke * 0.6);
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const x = nose - 1.9 * u - t ** 1.2 * plume + range(rng, -0.6, 0.6) * u;
      const y = rail - 5 * u - Math.sqrt(t) * 8.5 * u + Math.sin(t * 9 + p.seed) * 1.1 * u * t;
      const r = (0.65 + t * 3.4) * u * range(rng, 0.75, 1.25);
      puffs.push(`M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 1 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 1 ${n(-r * 2)} 0Z`);
    }

    // Water: the moon breaks into bars that spread with distance, and each lit window leaves a streak.
    const bars: string[] = [];
    const depth = size.h - water;
    const rows = Math.min(34, Math.floor(depth / (0.95 * u)));
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows;
      const y = water + depth * t;
      const half = mr * (0.95 - t * 0.45) * range(rng, 0.45, 1);
      const x = mx + range(rng, -0.16, 0.16) * mr;
      const gap = rng() < 0.45 ? range(rng, 0.1, 0.35) * half : 0;
      const o = n(0.5 * (1 - t) + 0.1);
      bars.push(gap ? `<path d="M${n(x - half)} ${n(y)}H${n(x - gap)}M${n(x + gap * 0.6)} ${n(y)}H${n(x + half)}" stroke-opacity="${o}"/>` : `<path d="M${n(x - half)} ${n(y)}H${n(x + half)}" stroke-opacity="${o}"/>`);
    }
    const ripples = Array.from({ length: 26 }, () => {
      const y = water + rng() * depth, w = range(rng, 3, 14) * u, x = rng() * size.w;
      return `M${n(x)} ${n(y)}h${n(w)}`;
    }).join("");

    const stop = (o: number, c: string, a = 1) => `<stop offset="${n(o)}" stop-color="${esc(c)}"${a < 1 ? ` stop-opacity="${n(a)}"` : ""}/>`;
    const defs =
      `<linearGradient id="nt-sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${n(water)}">${stop(0, p.bg)}${stop(0.45, mix(p.bg, p.haze, 0.28))}${stop(1, p.haze)}</linearGradient>` +
      `<linearGradient id="nt-water" gradientUnits="userSpaceOnUse" x1="0" y1="${n(water)}" x2="0" y2="${size.h}">${stop(0, mix(p.land, p.haze, 0.45))}${stop(1, mix(p.land, p.bg, 0.5))}</linearGradient>` +
      `<linearGradient id="nt-beam" gradientUnits="userSpaceOnUse" x1="${n(nose)}" y1="0" x2="${n(nose + 30 * u)}" y2="0">${stop(0, p.light, 0.5)}${stop(1, p.light, 0)}</linearGradient>` +
      `<linearGradient id="nt-smoke" gradientUnits="userSpaceOnUse" x1="${n(nose - 2 * u)}" y1="0" x2="${n(nose - 5 * u - plume)}" y2="0">${stop(0, mix(p.moon, p.haze, 0.55), 0.75)}${stop(0.5, mix(p.moon, p.haze, 0.45), 0.4)}${stop(1, mix(p.moon, p.haze, 0.35), 0)}</linearGradient>` +
      clearZonesMask("nt-zones", size, text.zones);
    const body =
      rect(0, 0, size.w, size.h, `fill="url(#nt-sky)"`) +
      `<g mask="url(#nt-zones)" fill="${moonC}">${stars.join("")}</g>` +
      moon + ridges +
      rect(0, water, size.w, size.h - water, `fill="url(#nt-water)"`) +
      `<path d="${ripples}" stroke="${esc(p.haze)}" stroke-opacity="0.35" stroke-width="${n(0.14 * u)}" stroke-linecap="round"/>` +
      `<g fill="none" stroke="${moonC}" stroke-width="${n(0.36 * u)}" stroke-linecap="round">${bars.join("")}</g>` +
      `<path d="${shine.join("")}" stroke="${light}" stroke-opacity="0.45" stroke-width="${n(0.5 * u)}" stroke-linecap="round"/>` +
      `<path d="${puffs.join("")}" fill="url(#nt-smoke)"/>` +
      beam + viaduct +
      `<g fill="${land}"><path d="${engine}${cars}"/>${wheels.join("")}</g><g fill="${light}">${windows.join("")}</g>` +
      text.svg;
    return svgDoc(size, defs, body);
  },
};

import type { Generator, ParamSchema, Preset } from "./types";
import { pick, range } from "./shared/rng";
import { darken, isDark, mix } from "./shared/color";
import { esc, n, rect, smoothPath, svgDoc, unit } from "./shared/svg";
import { backgroundParams, type BackgroundParams } from "./shared/background";
import { freeRows } from "./shared/layout";
import { clearZonesMask, layoutText, textParams, type TextParams } from "./shared/text";

type P = TextParams & BackgroundParams & {
  bg: string;
  body: string;
  patch: string;
  leaf: string;
  fish: number;
  scale: number;
  patches: number;
  ripples: number;
  pads: number;
  seed: number;
};

const params: ParamSchema<P> = {
  bg: { kind: "color", label: "Water", default: "#0c2530", group: "Colours", role: "bg" },
  body: { kind: "color", label: "Fish", default: "#f6efe4", group: "Colours", role: "fg" },
  patch: { kind: "color", label: "Markings", default: "#ee5a2e", group: "Colours", role: "accent" },
  leaf: { kind: "color", label: "Lily pads", default: "#2f7a5c", group: "Colours", role: "accent" },
  fish: { kind: "range", label: "Fish", min: 1, max: 12, step: 1, default: 2, group: "Pond", help: "The first two circle each other. The rest keep their distance." },
  scale: { kind: "range", label: "Fish size", min: 0.4, max: 1.6, step: 0.05, default: 1, group: "Pond" },
  patches: { kind: "range", label: "Markings", min: 0, max: 6, step: 1, default: 4, group: "Pond" },
  ripples: { kind: "range", label: "Ripples", min: 0, max: 10, step: 1, default: 4, group: "Pond" },
  pads: { kind: "range", label: "Lily pads", min: 0, max: 16, step: 1, default: 6, group: "Pond" },
  seed: { kind: "seed", label: "Seed", default: 17 },
  ...backgroundParams(),
  ...textParams({ "text.none": true, "text.line1": "Still water, *moving*.", "text.line2": "", "text.color": "#f6efe4", "text.position": "bottom-left", "text.font": "serif", "text.size": 4 }),
};

const presets: Preset<P>[] = [
  { id: "two-old-friends", title: "Two old friends", params: {} },
  { id: "temple-pond", title: "Temple pond", params: { bg: "#1f5a55", patch: "#e8452c", leaf: "#8fbf6a", fish: 7, scale: 0.6, pads: 10, ripples: 6, seed: 29 } },
  { id: "washi", title: "Washi (light)", params: { bg: "#ece5d6", body: "#fffdf8", patch: "#d13f2a", leaf: "#7f9a78", ripples: 5, pads: 4, seed: 8, "text.color": "#33322d" } },
  { id: "gold-leaf", title: "Gold leaf", params: { bg: "#000000", body: "#e9b949", patch: "#fff0c2", leaf: "#4d3b12", fish: 1, scale: 1.35, pads: 0, ripples: 3, seed: 3, "text.color": "#e9b949" } },
  { id: "midnight-school", title: "Midnight school", params: { bg: "#11142e", body: "#d9def7", patch: "#7c6cf2", leaf: "#283070", fish: 11, scale: 0.5, pads: 5, ripples: 7, seed: 52, "text.color": "#d9def7" } },
];

type Pt = [number, number];

/** Half-width of the body along its length, as a share of the length: snout, shoulders, then a long taper. */
const PROFILE: Pt[] = [[0, 0.012], [0.02, 0.04], [0.06, 0.063], [0.13, 0.083], [0.24, 0.099], [0.36, 0.1], [0.5, 0.086], [0.64, 0.062], [0.77, 0.036], [0.86, 0.022], [0.9, 0.02]];
function girth(t: number): number {
  const i = Math.max(1, PROFILE.findIndex((q) => q[0] >= t));
  if (t >= 0.9) return 0.02;
  const [a, wa] = PROFILE[i - 1]!, [b, wb] = PROFILE[i]!;
  return wa + ((wb - wa) * (t - a)) / (b - a);
}

/** A smooth closed loop through points. */
function loop(pts: Pt[]): string {
  const m = pts.length, at = (i: number) => pts[(i + m) % m]!;
  let d = `M${n(at(0)[0])} ${n(at(0)[1])}`;
  for (let i = 0; i < m; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d + "Z";
}

export const koi: Generator<P> = {
  id: "koi",
  name: "Koi",
  description: "Koi seen from above, circling each other in dark water among lily pads and slow ripples. Every fish has its own markings, and no two bend the same way.",
  params,
  presets,
  trueBlack: { bg: ["bg"] },
  render(p, size, rng) {
    const u = unit(size);
    const text = layoutText(p, size, { padding: 0.8 });
    const line = Math.max(0.5, 0.12 * u);

    /** One fish: nose at (x, y), swimming along `heading`, its spine bending by `curl` radians nose to tail. */
    const fish = (x: number, y: number, L: number, heading: number, curl: number): { shadow: string[]; svg: string } => {
      const flick = range(rng, 0.25, 0.5) * (rng() < 0.5 ? -1 : 1);
      const N = 48;
      const spine: Pt[] = [[x, y]];
      const dirs: number[] = [];
      for (let i = 0; i <= N * 1.3; i++) {
        const t = i / N;
        const a = heading + Math.PI + curl * t + flick * Math.sin(t * 5.2) * t;
        dirs.push(a);
        const [px, py] = spine[i]!;
        spine.push([px + (Math.cos(a) * L) / N, py + (Math.sin(a) * L) / N]);
      }
      /** A point t along the spine (0 nose, 0.9 tail root) and v to its side, both in body lengths. */
      const at = (t: number, v: number): Pt => {
        const f = Math.max(0, Math.min(dirs.length - 1.001, t * N)), i = Math.floor(f), k = f - i;
        const a = dirs[i]!, s = spine[i]!, e = spine[i + 1]!;
        return [s[0] + (e[0] - s[0]) * k - Math.sin(a) * v * L, s[1] + (e[1] - s[1]) * k + Math.cos(a) * v * L];
      };
      const ts = [0, 0.02, 0.06, 0.13, 0.22, 0.32, 0.42, 0.52, 0.62, 0.72, 0.81, 0.9];
      const body = loop([...ts.map((t) => at(t, girth(t))), ...ts.slice().reverse().map((t) => at(t, -girth(t)))]);

      // Fins are thin fans: a soft fill and a few rays.
      const rays: string[] = [];
      const fan = (root: Pt, tips: Pt[], back: Pt): string => {
        for (const q of tips) {
          const a = at(...root), b = at(root[0] + (q[0] - root[0]) * 0.93, root[1] + (q[1] - root[1]) * 0.93);
          rays.push(`M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`);
        }
        return smoothPath([at(...root), ...tips.map((q) => at(...q)), at(...back)]) + "Z";
      };
      const spread = range(rng, 0.8, 1.15);
      const fins = [1, -1].map((s) =>
        fan([0.19, s * 0.085], [[0.2, s * 0.17 * spread], [0.245, s * 0.225 * spread], [0.3, s * 0.225 * spread], [0.335, s * 0.18 * spread], [0.33, s * 0.13]], [0.26, s * 0.09]) +
        fan([0.55, s * 0.07], [[0.58, s * 0.115], [0.625, s * 0.135], [0.66, s * 0.115]], [0.63, s * 0.055]));
      const tail =
        fan([0.88, 0.012], [[1.0, 0.075], [1.1, 0.12], [1.2, 0.135], [1.17, 0.08], [1.1, 0.03]], [1.06, 0]) +
        fan([0.88, -0.012], [[1.0, -0.07], [1.09, -0.11], [1.18, -0.115], [1.15, -0.065], [1.09, -0.025]], [1.06, 0]);
      const dorsal = smoothPath([at(0.34, 0), at(0.42, 0.016), at(0.55, 0.02), at(0.68, 0.006), at(0.55, -0.008), at(0.42, -0.008), at(0.34, 0)]) + "Z";

      // Markings live in body coordinates, so they wrap to the fish however it bends.
      const marks: string[] = [];
      for (let i = 0; i < p.patches; i++) {
        const tc = 0.1 + ((i + range(rng, 0.2, 0.8)) / p.patches) * 0.72, vc = range(rng, -0.45, 0.45), rt = range(rng, 0.045, 0.1), rv = range(rng, 0.5, 0.95);
        marks.push(loop(Array.from({ length: 11 }, (_, j) => {
          const a = (j / 11) * Math.PI * 2, r = range(rng, 0.75, 1.2);
          const t = Math.max(0.03, Math.min(0.88, tc + Math.cos(a) * rt * r));
          return at(t, Math.max(-0.95, Math.min(0.95, vc + Math.sin(a) * rv * r)) * girth(t));
        })));
      }
      const scales: string[] = [];
      for (let r = 0; r < 17; r++) {
        const t = 0.26 + r * 0.034;
        for (let c = -2; c <= 2; c++) {
          const v = (c + (r % 2 ? 0.5 : 0)) * 0.36;
          if (Math.abs(v) > 0.8) continue;
          const g = girth(t), a = at(t, (v - 0.17) * g), m = at(t + 0.026, v * g), b = at(t, (v + 0.17) * g);
          scales.push(`M${n(a[0])} ${n(a[1])}Q${n(m[0])} ${n(m[1])} ${n(b[0])} ${n(b[1])}`);
        }
      }
      const gill = [1, -1].map((s) => smoothPath([at(0.15, s * 0.085), at(0.175, s * 0.055), at(0.165, s * 0.02)])).join("");
      const whisk = [1, -1].map((s) => smoothPath([at(0.02, s * 0.035), at(-0.0, s * 0.06), at(0.02, s * 0.085)])).join("");
      const eyes = [1, -1].map((s) => { const [ex, ey] = at(0.075, s * 0.058); return `<circle cx="${n(ex)}" cy="${n(ey)}" r="${n(0.0095 * L)}"/>`; }).join("");
      const dark = esc(darken(mix(p.bg, p.body, 0.15), 0.82)), finC = esc(mix(p.body, p.patch, isDark(p.bg) ? 0.12 : 0.3));
      return {
        shadow: [body, ...fins, tail],
        svg:
          `<path d="${fins.join("")}${tail}" fill="${finC}" fill-opacity="0.5"/><path d="${rays.join("")}" stroke="${esc(p.body)}" stroke-opacity="0.6" stroke-width="${n(line * 0.7)}"/>` +
          `<path d="${body}" fill="${esc(p.body)}"/><path d="${marks.join("")}" fill="${esc(p.patch)}"/>` +
          `<path d="${scales.join("")}${gill}" stroke="${dark}" stroke-opacity="0.22" stroke-width="${n(line * 0.8)}"/>` +
          `<path d="${dorsal}" fill="${finC}" fill-opacity="0.75" stroke="${dark}" stroke-opacity="0.3" stroke-width="${n(line * 0.6)}"/>` +
          `<path d="${whisk}" stroke="${esc(p.body)}" stroke-width="${n(line)}"/><g fill="${dark}">${eyes}</g>`,
      };
    };

    // Where things already are, as circles, so later fish and pads keep clear of them and of the quote.
    const taken: { x: number; y: number; r: number }[] = [];
    const clear = (x: number, y: number, r: number): boolean =>
      taken.every((c) => Math.hypot(c.x - x, c.y - y) > c.r + r) &&
      text.zones.every((z) => Math.hypot(Math.max(z.x - x, 0, x - z.x - z.w), Math.max(z.y - y, 0, y - z.y - z.h)) > r);

    const free = freeRows(size.h, text.zones, size.w * 0.2, size.w * 0.8);
    const bh = Math.max(free.to - free.from, size.h * 0.3);
    const cx = size.w / 2, cy = free.from + bh / 2;
    const school: { shadow: string[]; svg: string }[] = [];
    const total = Math.round(p.fish);
    const L = Math.min(56 * u, bh * 0.62, size.w * 0.62) * p.scale;
    const turn = rng() < 0.5 ? 1 : -1;
    if (total === 1) {
      const a = range(rng, -2.2, -0.9);
      school.push(fish(cx + Math.cos(a) * L * 0.5, cy + Math.sin(a) * L * 0.5, L, a, 0.7 * turn));
      taken.push({ x: cx, y: cy, r: L * 0.62 });
    } else {
      const r = L * 0.44, start = rng() * Math.PI;
      for (const k of [0, 1]) {
        const a = start + k * Math.PI;
        school.push(fish(cx + Math.cos(a) * r, cy + Math.sin(a) * r, L * (k ? 0.92 : 1), a + (turn * Math.PI) / 2, (turn * -0.9) / 0.44 * 0.95));
      }
      taken.push({ x: cx, y: cy, r: L * 0.68 });
    }
    for (let tries = 0; school.length < total && tries < 600; tries++) {
      const l = L * range(rng, 0.7, 1), x = rng() * size.w, y = rng() * size.h;
      if (!clear(x, y, l * 0.46)) continue;
      const a = rng() * Math.PI * 2;
      school.push(fish(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, l, a, range(rng, -0.9, 0.9)));
      taken.push({ x, y, r: l * 0.46 });
    }

    const pads: string[] = [];
    const veins: string[] = [], padShadow: string[] = [];
    for (let i = 0, tries = 0; i < p.pads && tries < 400; tries++) {
      const r = range(rng, 4, 10) * u, edge = rng() < 0.75;
      const x = edge ? pick(rng, [range(rng, -0.02, 0.2), range(rng, 0.8, 1.02)]) * size.w : rng() * size.w, y = rng() * size.h;
      if (!clear(x, y, r * 0.92)) continue;
      i++;
      taken.push({ x, y, r: r * 0.92 });
      const a = rng() * Math.PI * 2, gap = 0.22;
      const q = (ang: number, rad: number) => `${n(x + Math.cos(ang) * rad)} ${n(y + Math.sin(ang) * rad)}`;
      const d = `M${q(a, r * 0.12)}L${q(a + gap, r)}A${n(r)} ${n(r)} 0 1 1 ${q(a - gap, r)}Z`;
      padShadow.push(d);
      pads.push(`<path d="${d}" fill="${esc(mix(p.leaf, p.bg, range(rng, 0, 0.35)))}"/>`);
      for (let k = 1; k < 10; k++) veins.push(`M${q(a, r * 0.12)}L${q(a + gap + ((Math.PI * 2 - gap * 2) * k) / 10, r * 0.86)}`);
    }

    const rings: string[] = [];
    for (let i = 0; i < p.ripples; i++) {
      const x = i ? rng() * size.w : cx, y = i ? rng() * size.h : cy, r0 = (i ? range(rng, 4, 9) : 12) * u;
      const count = i ? 4 : 9;
      for (let k = 0; k < count; k++) rings.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r0 * (1 + k * 0.75))}" stroke-opacity="${n(0.26 * (1 - k / count))}"/>`);
    }

    // Ripples are a light line on dark water and a dark one on pale water.
    const wave = esc(isDark(p.bg) ? p.body : darken(p.bg, 0.45));
    const sh = esc(darken(p.bg, isDark(p.bg) ? 0.55 : 0.35)), glowC = mix(p.bg, p.body, 0.13);
    const defs =
      `<radialGradient id="ko-pond" gradientUnits="userSpaceOnUse" cx="${n(cx)}" cy="${n(cy)}" r="${n(Math.hypot(size.w, size.h) * 0.6)}"><stop offset="0" stop-color="${esc(p["background.trueBlack"] ? p.bg : glowC)}"/><stop offset="1" stop-color="${esc(p.bg)}"/></radialGradient>` +
      clearZonesMask("ko-zones", size, text.zones);
    const body =
      rect(0, 0, size.w, size.h, `fill="url(#ko-pond)"`) +
      `<g mask="url(#ko-zones)" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
      `<g transform="translate(${n(2 * u)} ${n(3 * u)})" fill="${sh}" opacity="0.45">${school.flatMap((f) => f.shadow).map((d) => `<path d="${d}"/>`).join("")}</g>` +
      school.map((f) => f.svg).join("") +
      `<g stroke="${wave}" stroke-width="${n(line)}">${rings.join("")}</g>` +
      `<path transform="translate(${n(0.7 * u)} ${n(1.1 * u)})" d="${padShadow.join("")}" fill="${sh}" fill-opacity="0.5"/>` +
      pads.join("") + `<path d="${veins.join("")}" stroke="${esc(darken(p.leaf, 0.35))}" stroke-opacity="0.6" stroke-width="${n(line)}"/>` +
      `</g>` +
      text.svg;
    return svgDoc(size, defs, body);
  },
};

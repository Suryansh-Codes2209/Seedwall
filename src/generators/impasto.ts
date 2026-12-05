import type { Generator, ParamSchema, Preset, Size } from "./types";
import { darken, isDark, lighten, mix } from "./shared/color";
import { createNoise2D, fbm } from "./shared/noise";
import { range } from "./shared/rng";
import { esc, grainFilter, grainRect, rect, svgDoc, unit } from "./shared/svg";
import { knifePrecision, paintKnife, type KnifePass } from "./shared/knife";
import { layoutText, textParams, type Box, type TextParams } from "./shared/text";

/**
 * Impasto: a palette-knife oil painting. A scene is a tone field (dark → light, plus an accent
 * weight) and a direction field. Thousands of flat, angular knife strokes sample it in three
 * passes (block-in, body, detail), and each stroke gets a lit ridge, a cast shadow and drag
 * striations so the paint reads as thick. No SVG lighting filters, so browsers and resvg match.
 */

type P = TextParams & {
  scene: string;
  ground: string;
  shadow: string;
  mid: string;
  light: string;
  accent: string;
  knife: number;
  relief: number;
  broken: number;
  lightFrom: string;
  vignette: number;
  grain: number;
  seed: number;
};

const SCENES = [
  { value: "panels", label: "Wood panels" },
  { value: "horizon", label: "Sun over water" },
  { value: "bloom", label: "Blooms" },
  { value: "peaks", label: "Mountains" },
  { value: "drift", label: "Abstract drift" },
  { value: "meadow", label: "Sea meadow" },
] as const;

const params: ParamSchema<P> = {
  scene: { kind: "select", label: "Subject", options: SCENES, default: "panels", group: "Painting" },
  ground: { kind: "color", label: "Ground (darkest)", default: "#1a0c05", group: "Colours", role: "bg" },
  shadow: { kind: "color", label: "Shadow", default: "#4a210c", group: "Colours", role: "accent" },
  mid: { kind: "color", label: "Mid tone", default: "#a4501f", group: "Colours", role: "accent" },
  light: { kind: "color", label: "Light", default: "#e9a75e", group: "Colours", role: "fg" },
  accent: { kind: "color", label: "Hot accent", default: "#ff7a2a", group: "Colours", role: "accent" },
  knife: { kind: "range", label: "Knife size", min: 0.75, max: 1.8, step: 0.05, default: 1, group: "Knife" },
  relief: { kind: "range", label: "Paint thickness", min: 0, max: 1, step: 0.05, default: 0.7, group: "Knife" },
  broken: { kind: "range", label: "Broken colour", min: 0, max: 1, step: 0.05, default: 0.45, group: "Knife" },
  lightFrom: {
    kind: "select",
    label: "Light from",
    options: [
      { value: "top-left", label: "Top left" },
      { value: "top", label: "Above" },
      { value: "top-right", label: "Top right" },
    ],
    default: "top-left",
    group: "Knife",
  },
  vignette: { kind: "range", label: "Vignette", min: 0, max: 0.8, step: 0.05, default: 0.35, group: "Knife" },
  grain: { kind: "range", label: "Canvas grain", min: 0, max: 0.3, step: 0.01, default: 0.08, group: "Knife" },
  seed: { kind: "seed", label: "Seed", default: 7 },
  ...textParams({ "text.line1": "Lay it on", "text.line2": "*thick*.", "text.color": "#f6e2c6", "text.font": "display", "text.size": 6, "text.position": "bottom-left" }),
};

const presets: Preset<P>[] = [
  { id: "ember-panels", title: "Ember Panels", params: {} },
  {
    id: "harbour-dusk",
    title: "Harbour Dusk",
    params: { scene: "horizon", ground: "#0c1222", shadow: "#24365c", mid: "#6e5b8c", light: "#f4bd86", accent: "#ff8a3d", seed: 3, "text.color": "#fbe7d2", "text.position": "top-left" },
  },
  {
    id: "still-life",
    title: "Still Life",
    params: { scene: "bloom", ground: "#111613", shadow: "#2c3d33", mid: "#b0465a", light: "#f4dccb", accent: "#f2b632", seed: 11, "text.none": true },
  },
  {
    id: "alpine",
    title: "Alpine",
    params: { scene: "peaks", ground: "#0f1720", shadow: "#2e4a64", mid: "#7f9db8", light: "#eef3f6", accent: "#e3a56c", seed: 5, "text.color": "#0f1720", "text.position": "upper" },
  },
  {
    id: "ochre-drift",
    title: "Ochre Drift",
    params: { scene: "drift", ground: "#1f130b", shadow: "#5b3a1e", mid: "#c27a37", light: "#f1d9aa", accent: "#2f7178", broken: 0.6, seed: 9, "text.none": true },
  },
  {
    id: "midnight-panels",
    title: "Midnight Panels",
    params: { ground: "#07090d", shadow: "#1d2533", mid: "#46536a", light: "#aeb9cb", accent: "#d8c39a", relief: 0.8, seed: 2, "text.color": "#e7ecf4" },
  },
  {
    id: "sea-meadow",
    title: "Sea Meadow",
    params: {
      scene: "meadow", ground: "#16302a", shadow: "#4f8547", mid: "#25569a", light: "#e6eef7", accent: "#f3eefb",
      knife: 1.5, relief: 0.05, broken: 0, lightFrom: "top-right", vignette: 0, grain: 0.05, seed: 1024,
      "text.none": true, "text.color": "#16302a", "text.position": "upper",
    },
  },
  {
    id: "sea-meadow-dusk",
    title: "Sea Meadow, Dusk",
    params: {
      scene: "meadow", ground: "#0a0d1a", shadow: "#1b3a3c", mid: "#22396a", light: "#bfc9df", accent: "#e4dcf3",
      knife: 1.5, relief: 0.05, broken: 0, lightFrom: "top-right", vignette: 0, grain: 0.05, seed: 1024,
      "text.none": true, "text.color": "#fbe7d2", "text.position": "upper",
    },
  },
];

/** What a scene says about one point (coordinates in units): tone 0..1, accent weight 0..1, stroke angle. */
/** `k`, when a scene sets it, scales the knife there and thins the body and detail passes (see `spot`). */
/** `z` marks a point the scene paints with its own flat layer (see `paintFlat`), so the knife skips it. */
interface Sample { v: number; a: number; ang: number; k?: number; z?: "sky" | "sea"; rim?: number }
/** A scene with a flat sky and sea also says where its horizon and sea end, in units. */
type Field = ((X: number, Y: number) => Sample) & { flat?: { horizon: number; shore: number; glowX: number } };

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0: number, e1: number, x: number): number => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

interface SceneCtx {
  W: number;
  H: number;
  rng: () => number;
  noise: (x: number, y: number) => number;
  noise2: (x: number, y: number) => number;
  /** -1 light from the left, 0 from above, +1 from the right. */
  side: number;
}

function panelsScene({ W, H, noise, side }: SceneCtx): Field {
  const cols = Math.max(2, Math.round(W / 34));
  const pw = W / cols;
  const rows = Math.max(1, Math.round(H / 55));
  const ph = H / rows;
  const frame = Math.min(pw, ph) * 0.15;
  const bevel = Math.min(pw, ph) * 0.1;
  const lx0 = side < 0 ? 0.25 : side > 0 ? 0.75 : 0.5;
  return (X, Y) => {
    const ci = Math.floor(X / pw);
    const ri = Math.floor(Y / ph);
    const lx = X - ci * pw;
    const ly = Y - ri * ph;
    const dl = lx - frame, dr = pw - frame - lx, dt = ly - frame, db = ph - frame - ly;
    const inner = Math.min(dl, dr, dt, db);
    const grainV = fbm(noise, X * 0.11 + ci * 7.3, Y * 0.016, 3);
    const grainH = fbm(noise, X * 0.016, Y * 0.11 + ri * 5.1, 3);
    const glow = 1 - Math.min(1, Math.hypot(X / W - lx0, (Y / H - 0.2) * 0.8) * 1.15);
    let v: number;
    let ang: number;
    if (inner < 0) {
      const stile = lx < frame || lx > pw - frame;
      ang = stile ? Math.PI / 2 : 0;
      v = 0.38 + 0.34 * (stile ? grainV : grainH) + 0.28 * glow;
      if (inner > -0.9) v = 0.06; // the dark seam around each raised panel
    } else if (inner < bevel) {
      // Bevel: the edges facing the light catch it, the others fall into shadow.
      const lit = inner === dt || (side <= 0 && inner === dl) || (side >= 0 && inner === dr);
      const vert = inner === dl || inner === dr;
      ang = vert ? Math.PI / 2 : 0;
      v = (lit ? 0.72 : 0.22) + 0.15 * grainV + 0.15 * glow;
    } else {
      ang = Math.PI / 2;
      v = 0.42 + 0.36 * grainV + 0.32 * glow;
    }
    return { v, a: smooth(0.68, 0.95, v) * 0.75, ang };
  };
}

function horizonScene({ W, H, noise, noise2 }: SceneCtx): Field {
  const hy = H * (H > W ? 0.58 : 0.62);
  const m = Math.min(W, H);
  const sx = W * 0.64;
  const sy = hy - m * 0.13;
  const sr = m * 0.07;
  return (X, Y) => {
    const shore = 1.2 + 3.2 * Math.max(0, fbm(noise2, X * 0.035, 3.3, 3) + 0.15);
    const d = Math.hypot(X - sx, Y - sy);
    const glow = Math.exp(-((d / (m * 0.26)) ** 2));
    if (Y < hy - shore) {
      const t = Y / hy;
      const cloud = fbm(noise, X * 0.022, Y * 0.1, 4);
      if (d < sr) return { v: 1, a: 0.85, ang: Math.atan2(Y - sy, X - sx) + Math.PI / 2 };
      const v = 0.28 + 0.42 * t ** 1.6 + 0.42 * glow + 0.32 * cloud;
      return { v, a: clamp01(glow * 0.9 + Math.max(0, cloud) * glow * 1.5), ang: cloud * 0.5 };
    }
    if (Y < hy) return { v: 0.08 + 0.06 * fbm(noise2, X * 0.2, Y * 0.2, 2), a: 0, ang: 0 };
    const depth = (Y - hy) / Math.max(1, H - hy);
    const ripple = fbm(noise, X * 0.05, Y * 0.32, 3);
    const col = Math.exp(-(((X - sx) / (sr * 0.8 + depth * m * 0.16)) ** 2));
    const bands = 0.5 + 0.5 * Math.sin(Y * 1.9 + ripple * 5);
    const refl = col * bands * (1 - depth * 0.45);
    const v = 0.2 + 0.18 * (1 - depth) + 0.7 * refl + 0.16 * ripple;
    return { v, a: refl * 0.85, ang: ripple * 0.25 };
  };
}

function bloomScene({ W, H, rng, noise, side }: SceneCtx): Field {
  const count = Math.max(3, Math.min(5, Math.round((W * H) / 5000)));
  const blooms = Array.from({ length: count }, (_, i) => ({
    x: range(rng, 0.14, 0.86) * W,
    y: range(rng, 0.14, 0.86) * H,
    r: range(rng, 13, 21) * (i === 0 ? 1.3 : 1),
    k: Math.floor(range(rng, 5, 9)),
    rot: rng() * Math.PI,
  }));
  const la = side < 0 ? -Math.PI * 0.75 : side > 0 ? -Math.PI * 0.25 : -Math.PI / 2;
  return (X, Y) => {
    const g = fbm(noise, X * 0.03, Y * 0.03, 3);
    let best: Sample = { v: 0.16 + 0.16 * g, a: 0, ang: Math.PI / 4 + g * 1.6 };
    let bestQ = Infinity;
    for (const b of blooms) {
      const dx = X - b.x;
      const dy = Y - b.y;
      const r = Math.hypot(dx, dy);
      const th = Math.atan2(dy, dx);
      const edge = b.r * (0.55 + 0.45 * Math.abs(Math.cos((b.k * (th - b.rot)) / 2)));
      const q = r / edge;
      if (q < 1 && q < bestQ) {
        bestQ = q;
        if (r < b.r * 0.2) best = { v: 0.3 + 0.35 * (1 - r / (b.r * 0.2)), a: 1, ang: th + Math.PI / 2 };
        else best = { v: 0.42 + 0.42 * (1 - q) ** 0.6 + 0.16 * Math.cos(th - la), a: 0, ang: th };
      } else if (q < 1.3 && bestQ === Infinity) best = { ...best, v: best.v - 0.07 };
    }
    return best;
  };
}

function peaksScene({ W, H, noise, noise2, side }: SceneCtx): Field {
  const layers = 4;
  const ridge = (i: number, X: number): number => {
    const base = H * (0.36 + i * 0.14);
    const amp = 22 - i * 3;
    const ridged = 1 - Math.abs(fbm(noise, X * (0.018 + i * 0.009) + i * 31.7, i * 7.7, 4) * 1.6);
    return base - amp * ridged;
  };
  return (X, Y) => {
    for (let i = layers - 1; i >= 0; i--) {
      const top = ridge(i, X);
      if (Y < top) continue;
      const depthT = i / (layers - 1);
      const dy = Y - top;
      // A rough surface per range: its x-gradient decides which faces turn to the light.
      const m = (x: number, y: number): number => fbm(noise2, x * 0.045 + i * 9.1, y * 0.07, 3);
      const gx = m(X + 0.6, Y) - m(X - 0.6, Y);
      const gy = m(X, Y + 0.6) - m(X, Y - 0.6);
      const slope = ridge(i, X + 0.5) - ridge(i, X - 0.5);
      const face = side === 0 ? -Math.tanh(gy * 10) : side * Math.tanh((gx + slope * 0.08) * 10);
      let v = 0.78 - depthT * 0.6 + face * (0.2 - depthT * 0.06) + 0.12 * m(X, Y);
      if (i <= 1 && dy < 2 + (1 - depthT) * 3 + 2.5 * m(X * 2, Y)) v = 0.97 - 0.1 * depthT; // snow on the far ridges
      v += 0.12 * smooth(6, 20, dy) * (1 - depthT * 0.5); // haze pooling in the valley
      const ang = dy < 6 ? Math.atan(slope) : Math.atan2(gy, gx) + Math.PI / 2;
      return { v, a: 0, ang };
    }
    const t = clamp01(Y / (H * 0.5));
    const cloud = fbm(noise, X * 0.02 + 50, Y * 0.08, 3);
    return { v: 0.55 + 0.32 * t + 0.25 * cloud, a: smooth(0.5, 1, t) * 0.6, ang: cloud * 0.4 };
  };
}

function driftScene({ noise, noise2 }: SceneCtx): Field {
  return (X, Y) => {
    const f = fbm(noise, X * 0.017, Y * 0.017, 4);
    const g = fbm(noise2, X * 0.028 + 9, Y * 0.028, 3);
    const raw = clamp01(0.5 + f * 1.1);
    const v = Math.round(raw * 5) / 5 * 0.55 + raw * 0.45;
    return { v, a: smooth(0.12, 0.32, g), ang: f * Math.PI * 2.2 + g };
  };
}

function meadowScene({ W, H, rng, noise, noise2 }: SceneCtx): Field {
  const tall = H > W;
  const hy = H * (tall ? 0.72 : 0.78); // sea horizon
  const shore = H * (tall ? 0.83 : 0.925); // mean top of the meadow
  const gx = W * (tall ? 0.68 : 0.72); // where the light pools on the horizon
  const bx = W * range(rng, 0.1, 0.22); // one rounded bush, left
  const br = tall ? 15 : 19;
  const field: Field = (X, Y) => {
    // A little stroke-to-stroke wander, from the scene rather than random tones, so no stray colour lands in the sky.
    const wander = noise2(X * 0.45 + 13, Y * 0.9);
    const roll = fbm(noise2, X * 0.02, 7.1, 3) * 5;
    const hump = Math.max(0, 1 - ((X - bx) / br) ** 2);
    const edge = shore + roll - hump * br * 0.6 * (1 + 0.3 * fbm(noise, X * 0.16, 2.2, 2));
    if (Y >= edge) {
      const d = clamp01((Y - edge) / Math.max(1, H - edge));
      const blades = fbm(noise, X * 0.22, Y * 0.05, 3);
      const rim = 1 - smooth(0, 3.5, Y - edge);
      const f = fbm(noise2, X * 0.5 + 40, Y * 0.5, 2);
      const bush = hump > 0 && Y < shore + roll;
      const flower = d > 0.05 && d < 0.55 && !bush ? smooth(0.18, 0.28, f) : 0;
      return {
        v: Math.min(0.42, Math.max(0.04, 0.3 - 0.2 * d + 0.12 * blades + 0.1 * rim + (bush ? 0.06 * hump : 0) + 0.035 * wander)),
        a: flower * 0.9,
        ang: bush ? Math.atan2(Y - shore, X - bx) + Math.PI / 2 : -Math.PI / 2 + blades * 0.5,
        k: flower > 0.3 ? 0.55 : undefined, // flowers are small dabs, not whole blades
        rim: Y - edge,
      };
    }
    if (Y >= hy) {
      // Sea: dark at the horizon, long flat swells, a broken path of light under the glow.
      const d = clamp01((Y - hy) / Math.max(1, shore - hy));
      const ripple = fbm(noise, X * 0.045, Y * 0.4, 3);
      const swell = Math.max(0, Math.sin(Y * 1.15 + ripple * 3.5)) ** 3;
      const col = Math.exp(-(((X - gx) / (6 + d * 16)) ** 2));
      const glint = col * (0.5 + 0.5 * Math.sin(Y * 2.1 + ripple * 5)) * (1 - d * 0.5);
      return {
        v: 0.695 - 0.075 * d + 0.025 * ripple + 0.02 * swell + 0.1 * glint,
        a: glint * 0.12,
        ang: ripple * 0.04,
        z: "sea",
      };
    }
    // Sky: deep and calm high up, paling to a soft haze that lies on the horizon. Long level cloud banks,
    // close in tone to the sky around them, so the flat layer's strokes blend instead of reading as shards.
    const t = clamp01(Y / hy);
    const low = smooth(0.72, 0.98, t);
    const glow = Math.exp(-((Math.hypot(X - gx, (Y - hy) * 1.6) / 50) ** 2));
    const bank = Math.max(0, fbm(noise, X * 0.012, Y * 0.06, 3));
    return {
      v: Math.min(0.99, 0.67 + 0.3 * smooth(tall ? 0.79 : 0.83, 1.02, t) ** 1.8 + 0.05 * glow * low + 0.075 * bank * smooth(0.25, 0.85, t)),
      a: clamp01(glow * 0.5 * smooth(0.8, 1, t)),
      ang: 0,
      z: "sky",
    };
  };
  return Object.assign(field, { flat: { horizon: hy, shore, glowX: gx } });
}

const SCENE_FNS: Record<string, (c: SceneCtx) => Field> = {
  panels: panelsScene,
  horizon: horizonScene,
  bloom: bloomScene,
  peaks: peaksScene,
  drift: driftScene,
  meadow: meadowScene,
};

/**
 * The flat layer of a scene with a sky and sea (meadow). The sky is long, rounded, level strokes close
 * in tone to their neighbours, blurred together so it reads as blended paint over the underpainting,
 * with a soft glow lying on the horizon. The sea is a flatter band of long thin horizontal strokes with
 * a few light glints. Each is clipped at the horizon, so the line between them stays crisp and straight.
 */
function paintFlat(
  f: NonNullable<Field["flat"]>,
  sample: (x: number, y: number) => Sample,
  size: Size,
  u: number,
  rng: () => number,
  ramp: (v: number) => string,
  light: string,
  accent: string,
): { defs: string; svg: string } {
  const W = size.w / u;
  const hy = f.horizon;
  const n = (v: number): string => String(Math.round(v * u * 10) / 10);
  const tone = (X: number, Y: number, jit: number): string => {
    const s = sample(X * u, Y * u);
    const c = ramp(clamp01(s.v + (rng() - 0.5) * jit));
    return s.a > 0 ? mix(c, accent, s.a * 0.6) : c;
  };
  const stroke = (x0: number, y0: number, len: number, w: number, tilt: number, sag: number, c: string, o: number): string =>
    `<path d="M${n(x0)} ${n(y0 - tilt / 2)}Q${n(x0 + len / 2)} ${n(y0 + sag)} ${n(x0 + len)} ${n(y0 + tilt / 2)}" stroke="${esc(c)}" stroke-width="${n(w)}" stroke-opacity="${Math.round(o * 100) / 100}"/>`;

  let sky = "";
  for (let y = -3; y < hy + 3; y += 2.4) {
    const t = clamp01(y / hy);
    for (let x = -range(rng, 10, 30); x < W + 10; ) {
      const len = range(rng, 24, 52) * (1 - 0.35 * t);
      const w = range(rng, 4.5, 8) * (1 - 0.45 * smooth(0.75, 1, t));
      const cy = y + (rng() - 0.5) * 1.6;
      sky += stroke(x, cy, len, w, (rng() - 0.5) * 0.05 * len, (rng() - 0.5) * 1.4, tone(x + len / 2, Math.min(cy, hy - 0.4), 0.02), range(rng, 0.55, 0.9));
      x += len * range(rng, 0.45, 0.8);
    }
  }
  // The glow on the horizon, under the light.
  const glow = `<ellipse cx="${n(f.glowX)}" cy="${n(hy)}" rx="${n(W * 0.42)}" ry="${n(7)}" fill="url(#im-glow)"/>`;

  let sea = "";
  for (let y = hy - 0.4; y < f.shore + 4; y += 0.85) {
    for (let x = -range(rng, 5, 25); x < W + 5; ) {
      const len = range(rng, 14, 42);
      if (sample((x + len / 2) * u, Math.max(y, hy + 0.2) * u).z !== "sea") {
        x += len * 0.6; // under the meadow
        continue;
      }
      sea += stroke(x, y + (rng() - 0.5) * 0.4, len, range(rng, 1.1, 1.9), (rng() - 0.5) * 0.02 * len, (rng() - 0.5) * 0.3, tone(x + len / 2, Math.max(y, hy + 0.2), 0.03), range(rng, 0.8, 1));
      x += len * range(rng, 0.5, 0.85);
    }
  }
  let glints = "";
  const gl = mix(light, accent, 0.3);
  for (let i = 0; i < 34; i++) {
    const y = range(rng, hy + 0.6, f.shore + 2);
    const d = (y - hy) / Math.max(1, f.shore - hy);
    const near = rng() < 0.75;
    const x = near ? f.glowX + (rng() - 0.5) * (8 + 26 * d) * 2 : range(rng, 0, W);
    const len = range(rng, 1.2, near ? 5 : 3) * (0.6 + 0.4 * d);
    glints += stroke(x - len / 2, y, len, range(rng, 0.3, 0.55), 0, 0, gl, range(rng, 0.35, 0.75) * (near ? 1 : 0.5));
  }

  const blur = (id: string, sd: number): string =>
    `<filter id="${id}" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="${n(sd)}"/></filter>`;
  const defs =
    blur("im-soft", 0.9) +
    blur("im-softer", 2.2) +
    blur("im-sea", 0.15) +
    `<radialGradient id="im-glow"><stop offset="0" stop-color="${esc(gl)}" stop-opacity="0.75"/><stop offset="1" stop-color="${esc(gl)}" stop-opacity="0"/></radialGradient>` +
    `<clipPath id="im-sky"><rect x="0" y="0" width="${size.w}" height="${n(hy)}"/></clipPath>` +
    `<clipPath id="im-water"><rect x="0" y="${n(hy)}" width="${size.w}" height="${size.h}"/></clipPath>`;
  const svg =
    `<g fill="none" stroke-linecap="round" clip-path="url(#im-sky)"><g filter="url(#im-soft)">${sky}</g><g filter="url(#im-softer)">${glow}</g></g>` +
    `<g fill="none" stroke-linecap="round" clip-path="url(#im-water)"><g filter="url(#im-sea)">${sea}${glints}</g></g>`;
  return { defs, svg };
}

/**
 * Scenes with large light areas get a flat underpainting (the scene's own tones down the middle of
 * the canvas) instead of the bare Ground, so gaps between strokes don't show as dark specks.
 */
const UNDERPAINTED = new Set(["meadow"]);

/** 0 outside every zone, 1 inside, smooth over `soft` px. */
function zoneWeight(zones: Box[], x: number, y: number, soft: number): number {
  let w = 0;
  for (const z of zones) {
    const dx = Math.max(z.x - x, 0, x - (z.x + z.w));
    const dy = Math.max(z.y - y, 0, y - (z.y + z.h));
    w = Math.max(w, 1 - smooth(0, soft, Math.hypot(dx, dy)));
  }
  return w;
}

export const impasto: Generator<P> = {
  id: "impasto",
  name: "Impasto",
  description: "A palette-knife oil painting: thick, angular strokes that follow the form, with lit ridges and cast shadows.",
  params,
  presets,
  render(p, size: Size, rng) {
    const u = unit(size);
    const W = size.w / u;
    const H = size.h / u;
    const text = layoutText(p, size);
    const side = p.lightFrom === "top-left" ? -1 : p.lightFrom === "top-right" ? 1 : 0;
    const ctx: SceneCtx = { W, H, rng, noise: createNoise2D(rng), noise2: createNoise2D(rng), side };
    const field = (SCENE_FNS[p.scene] ?? panelsScene)(ctx);

    // Leave a calm, flat passage behind the words, the way a painter would.
    const calmTone = isDark(p["text.color"]) ? 0.9 : 0.12;
    const sample = (x: number, y: number): Sample & { calm: number } => {
      const s = field(x / u, y / u);
      // Light falls off toward the edges of the canvas.
      const vx = x / size.w - 0.5, vy = y / size.h - 0.45;
      s.v *= 1 - p.vignette * Math.min(1, (vx * vx + vy * vy) * 2.6);
      const calm = text.zones.length ? zoneWeight(text.zones, x, y, 5 * u) : 0;
      return { v: clamp01(s.v + (calmTone - s.v) * calm * 0.7), a: clamp01(s.a) * (1 - calm * 0.85), ang: s.ang, k: s.k, z: s.z, rim: s.rim, calm };
    };

    const ramp = (v: number): string =>
      v < 1 / 3 ? mix(p.ground, p.shadow, v * 3) : v < 2 / 3 ? mix(p.shadow, p.mid, v * 3 - 1) : mix(p.mid, p.light, v * 3 - 2);

    const k = p.knife;
    const passes: KnifePass[] = [
      { len: 11 * k * u, wid: 5.2 * k * u, step: 4.6 * k * u, jitter: 0.5, relief: 0.3 },
      { len: 5.8 * k * u, wid: 2.4 * k * u, step: 3.0 * k * u, jitter: 0.35, relief: 1 },
      { len: 3.2 * k * u, wid: 1.3 * k * u, step: 2.2 * k * u, jitter: 0.3, relief: 1 },
    ];

    const flat = field.flat ? paintFlat(field.flat, sample, size, u, rng, ramp, p.light, p.accent) : null;
    let prev = p.mid;
    const strokes = paintKnife({
      size,
      rng,
      passes,
      relief: p.relief,
      side,
      hiTint: lighten(p.light, 0.45),
      loTint: darken(p.ground, 0.6),
      q: knifePrecision(size),
      spot: (x, y, _pass, i) => {
        const s = sample(x, y);
        if (s.z) return null; // the flat layer paints this
        if (s.rim !== undefined && i === 0 && s.rim < 6) return null; // no broad block-in shards along the meadow's top
        if (i === 0 && s.k !== undefined && s.k < 1) s.a = 0; // flowers only in the smaller knives
        // Where a scene asks for a broad knife, the body pass thins out and the detail pass stops,
        // leaving flat, soft block-in strokes (a calm sky).
        if (s.k !== undefined && i === 1 && rng() < (s.k - 1) / 0.2) return null;
        if (i === 2) {
          if (s.k !== undefined && s.k > 1.1) return null;
          // Detail strokes gather at edges of form, and never in the calm passage.
          const e = 1.2 * u;
          const gx = field((x + e) / u, y / u).v - field((x - e) / u, y / u).v;
          const gy = field(x / u, (y + e) / u).v - field(x / u, (y - e) / u).v;
          if (rng() > 0.22 + Math.hypot(gx, gy) * 3 || s.calm > 0.4) return null;
        }
        let v = s.v + (rng() - 0.5) * 0.2 * p.broken;
        if (rng() < 0.1 * p.broken) v += (rng() - 0.5) * 0.45; // a stray stroke of a neighbouring tone
        let c = ramp(clamp01(v));
        if (s.a > 0) c = mix(c, p.accent, s.a * range(rng, 0.55, 1));
        c = mix(c, prev, rng() * 0.18 * p.broken); // the knife carries some of the last colour
        prev = c;
        return { color: c, ang: s.ang, relief: 1 - s.calm * 0.6, scale: s.k };
      },
    });

    let under = "";
    if (UNDERPAINTED.has(p.scene)) {
      const stops = Array.from({ length: 41 }, (_, i) => `<stop offset="${i / 40}" stop-color="${esc(ramp(clamp01(field(W / 2, (H * i) / 40).v)))}"/>`);
      under = `<linearGradient id="im-under" x1="0" y1="0" x2="0" y2="1">${stops.join("")}</linearGradient>`;
    }
    const defs = (p.grain > 0 ? grainFilter("im-grain", p.grain, 0.9) : "") + under + (flat?.defs ?? "");
    const body =
      rect(0, 0, size.w, size.h, `fill="${under ? "url(#im-under)" : esc(p.ground)}"`) +
      (flat?.svg ?? "") +
      strokes +
      (p.grain > 0 ? grainRect(size, "im-grain") : "") +
      text.svg;
    return svgDoc(size, defs, body);
  },
};

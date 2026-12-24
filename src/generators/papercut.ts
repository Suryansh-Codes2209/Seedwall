import type { Generator, ParamSchema, Preset } from "./types";
import { range } from "./shared/rng";
import { darken, lighten, mix } from "./shared/color";
import { contourPaths } from "./shared/contours";
import { createNoise2D, fbm } from "./shared/noise";
import { esc, n, rect, svgDoc, unit } from "./shared/svg";
import { backgroundParams, type BackgroundParams } from "./shared/background";
import { layoutText, textParams, type TextParams } from "./shared/text";

type P = TextParams & BackgroundParams & {
  bg: string;
  middle: string;
  light: string;
  shape: string;
  layers: number;
  opening: number;
  detail: number;
  depth: number;
  sun: boolean;
  seed: number;
};

const params: ParamSchema<P> = {
  bg: { kind: "color", label: "Top sheet", default: "#141b33", group: "Colours", role: "bg" },
  middle: { kind: "color", label: "Middle sheets", default: "#b0386b", group: "Colours", role: "accent" },
  light: { kind: "color", label: "Behind it all", default: "#ffd9a0", group: "Colours", role: "accent" },
  shape: { kind: "select", label: "Cut", options: [{ value: "canyon", label: "Canyon" }, { value: "well", label: "Well" }, { value: "islands", label: "Islands" }], default: "canyon", group: "Paper" },
  layers: { kind: "range", label: "Sheets", min: 3, max: 12, step: 1, default: 8, group: "Paper" },
  opening: { kind: "range", label: "Opening", min: 0.2, max: 1, step: 0.05, default: 0.6, group: "Paper" },
  detail: { kind: "range", label: "Wander", min: 0, max: 1, step: 0.05, default: 0.5, group: "Paper" },
  depth: { kind: "range", label: "Shadow depth", min: 0, max: 1, step: 0.05, default: 0.55, group: "Paper" },
  sun: { kind: "toggle", label: "Sun at the bottom", default: true, group: "Paper" },
  seed: { kind: "seed", label: "Seed", default: 12 },
  ...backgroundParams(),
  ...textParams({ "text.none": true, "text.line1": "Go one layer *deeper*.", "text.line2": "", "text.color": "#ffe9cf", "text.position": "bottom-left", "text.font": "display", "text.size": 4.6 }),
};

const presets: Preset<P>[] = [
  { id: "slot-canyon", title: "Slot canyon", params: {} },
  { id: "reef", title: "Reef", params: { bg: "#06283d", middle: "#1a8a9a", light: "#d8fff0", shape: "islands", layers: 7, opening: 0.55, sun: false, seed: 27, "text.color": "#d8fff0" } },
  { id: "letterpress", title: "Letterpress (light)", params: { bg: "#f4efe6", middle: "#e8b49a", light: "#c8463c", shape: "well", layers: 7, opening: 0.55, depth: 0.45, sun: false, seed: 5, "text.color": "#5a2a26" } },
  { id: "forest-floor", title: "Forest floor", params: { bg: "#0d2219", middle: "#3f7d4e", light: "#f2efb0", shape: "well", layers: 9, opening: 0.7, detail: 0.7, seed: 18, "text.color": "#eef0c8" } },
  { id: "ink-well", title: "Ink well", params: { bg: "#000000", middle: "#26262c", light: "#e8e6e1", shape: "canyon", layers: 10, opening: 0.45, detail: 0.35, sun: false, seed: 40, "text.color": "#e8e6e1" } },
];

const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export const papercut: Generator<P> = {
  id: "papercut",
  name: "Papercut",
  description: "Sheets of coloured paper stacked with a gap between them, each cut a little wider than the one below, so you look down through the hole to the light at the bottom.",
  params,
  presets,
  trueBlack: { bg: ["bg"] },
  render(p, size, rng) {
    const u = unit(size);
    const text = layoutText(p, size, { padding: 0.7 });
    const noise = createNoise2D(rng), fine = createNoise2D(rng);
    const long = Math.max(size.w, size.h);
    const cell = Math.max(1.7 * u, long / 100);
    // The field runs past the canvas on every side so no cut edge shows along the border.
    const pad = 4;
    const cols = Math.ceil(size.w / cell) + pad * 2, rows = Math.ceil(size.h / cell) + pad * 2;
    const layers = Math.round(p.layers);

    const angle = range(rng, -0.5, 0.5) + (size.h > size.w ? Math.PI / 2 - 0.25 : 0.12);
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const cx = size.w * range(rng, 0.42, 0.58), cy = size.h * range(rng, 0.42, 0.56);
    const reach = p.opening * (p.shape === "canyon" ? 46 : 62) * u;
    const stretchX = size.w > size.h ? Math.min(1.5, size.w / size.h) : 1, stretchY = size.h > size.w ? Math.min(1.6, size.h / size.w) : 1;

    /** Depth of the cut at a point: above 0 the top sheet is open, near 1 all of them are. */
    const field = (x: number, y: number): number => {
      const wob = fbm(noise, x / (42 * u), y / (42 * u), 2) * (0.7 + p.detail) + fbm(fine, x / (15 * u), y / (15 * u), 2) * p.detail * 0.28;
      let f: number;
      if (p.shape === "canyon") {
        const along = (x - cx) * ca + (y - cy) * sa, across = -(x - cx) * sa + (y - cy) * ca;
        const bend = Math.sin(along / (34 * u) + p.seed) * 11 * u;
        f = 1.05 - Math.abs(across - bend) / reach + wob * 0.75;
      } else if (p.shape === "well") f = 1.15 - Math.hypot((x - cx) / stretchX, (y - cy) / stretchY) / reach + wob * 0.7;
      else f = (p.opening - 0.32) * 1.1 + wob * 1.9;
      // Keep the top sheet whole under the quote and the lock-screen clock.
      for (const z of text.zones) {
        const dx = Math.max(z.x - x, 0, x - z.x - z.w), dy = Math.max(z.y - y, 0, y - z.y - z.h);
        f -= (1 - smooth(Math.hypot(dx, dy) / (16 * u))) * 2.6;
      }
      return f;
    };
    // Paper is where the depth is low, so store it negated. The outermost samples are "no paper",
    // which closes every loop well outside the canvas.
    const grid = new Float32Array((cols + 1) * (rows + 1)).fill(-1e3);
    let deepest = { x: cx, y: cy, f: -1e3 };
    for (let j = 1; j < rows; j++)
      for (let i = 1; i < cols; i++) {
        const x = (i - pad) * cell, y = (j - pad) * cell, f = field(x, y);
        grid[j * (cols + 1) + i] = -f;
        // The sun sits in the deepest spot, with a pull towards the middle of the canvas.
        const pull = f - Math.hypot(x - cx, y - cy) / (60 * u);
        if (pull > deepest.f) deepest = { x, y, f: pull };
      }

    const colour = (t: number): string => (t < 0.5 ? mix(p.light, p.middle, t * 2) : mix(p.middle, p.bg, t * 2 - 1));
    const sheets: string[] = [];
    for (let k = 1; k <= layers; k++) {
      const t = k / layers;
      const level = 1 - t;
      // A sheet covers everywhere the cut has not reached its depth.
      const d = contourPaths(grid, cols, rows, cell, -level, { closed: true, ox: -pad * cell, oy: -pad * cell });
      if (!d) continue;
      const c = colour(t), drop = (0.35 + p.depth * 1.5) * u * (0.7 + t * 0.6);
      const shadow = esc(darken(colour(Math.max(0, t - 1 / layers)), 0.75));
      // The gap's shadow: a few offset copies, wide and faint to tight and dark, instead of a blur.
      const cast = p.depth > 0 ? [1.8, 1.1, 0.5].map((m) => `<path d="${d}" transform="translate(${n(drop * m * 0.45)} ${n(drop * m)})" fill="${shadow}" fill-opacity="${n(0.12 + p.depth * 0.18)}"/>`).join("") : "";
      sheets.push(`${cast}<path d="${d}" fill="${esc(c)}" stroke="${esc(lighten(c, 0.16))}" stroke-width="${n(0.16 * u)}"/>`);
    }
    const sun = p.sun
      ? [3.2, 2.3, 1.55, 1].map((m, i) => `<circle cx="${n(deepest.x)}" cy="${n(deepest.y)}" r="${n(6 * u * m)}" fill="${i < 3 ? "#ffffff" : esc(lighten(p.light, 0.75))}"${i < 3 ? ` fill-opacity="0.16"` : ""}/>`).join("")
      : "";
    return svgDoc(size, "", rect(0, 0, size.w, size.h, `fill="${esc(p.light)}"`) + sun + `<g fill-rule="evenodd" stroke-linejoin="round">${sheets.join("")}</g>` + text.svg);
  },
};

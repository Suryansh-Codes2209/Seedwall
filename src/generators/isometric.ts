import type { Generator, ParamSchema, Preset } from "./types";
import { range } from "./shared/rng";
import { esc, n, rect, svgDoc, unit } from "./shared/svg";
import { clearZonesMask, layoutText, textParams, type TextParams } from "./shared/text";

type P = TextParams & {
  bg: string;
  topColor: string;
  leftColor: string;
  rightColor: string;
  gridSize: number;
  maxHeight: number;
  gap: number;
  outline: boolean;
  seed: number;
};

const params: ParamSchema<P> = {
  bg: { kind: "color", label: "Background", default: "#f5f5f3", group: "Colours", role: "bg" },
  topColor: { kind: "color", label: "Top face", default: "#ffffff", group: "Colours", role: "fg" },
  leftColor: { kind: "color", label: "Left face", default: "#d9d9d4", group: "Colours", role: "accent" },
  rightColor: { kind: "color", label: "Right face", default: "#a8a8a0", group: "Colours", role: "accent" },
  gridSize: { kind: "range", label: "Grid size", min: 4, max: 16, step: 1, default: 8, group: "Layout" },
  maxHeight: { kind: "range", label: "Max height", min: 1, max: 14, step: 1, default: 6, group: "Layout" },
  gap: { kind: "range", label: "Gap", min: 0, max: 0.35, step: 0.05, default: 0.1, group: "Layout" },
  outline: { kind: "toggle", label: "Outline", default: true, group: "Style" },
  seed: { kind: "seed", label: "Seed", default: 1 },
  ...textParams({ "text.line1": "Stack *up*.", "text.line2": "", "text.color": "#1c1c1a" }),
};

const presets: Preset<P>[] = [
  { id: "studio", title: "White Studio", params: {} },
  {
    id: "pastel",
    title: "Pastel Toys",
    params: {
      bg: "#fdf6ec",
      topColor: "#ffd6e0",
      leftColor: "#ffef9f",
      rightColor: "#90f1ef",
      gridSize: 7,
      maxHeight: 5,
      gap: 0.15,
      "text.color": "#2b2d42",
    },
  },
  {
    id: "neon",
    title: "Neon Wireframe",
    params: {
      bg: "#090a14",
      topColor: "#14182b",
      leftColor: "#0e1324",
      rightColor: "#080b16",
      gridSize: 10,
      maxHeight: 8,
      gap: 0.1,
      outline: true,
      "text.color": "#00f5d4",
    },
  },
  {
    id: "towers",
    title: "Sparse Towers",
    params: {
      bg: "#12151a",
      topColor: "#e2e8f0",
      leftColor: "#64748b",
      rightColor: "#334155",
      gridSize: 6,
      maxHeight: 12,
      gap: 0.25,
      outline: false,
      seed: 7,
      "text.color": "#f8fafc",
    },
  },
];

function poly(pts: [number, number][], fill: string, stroke: string, sw: number): string {
  const points = pts.map(([x, y]) => `${n(x)},${n(y)}`).join(" ");
  const s = sw > 0 ? ` stroke="${esc(stroke)}" stroke-width="${n(sw)}" stroke-linejoin="round"` : "";
  return `<polygon points="${points}" fill="${esc(fill)}"${s}/>`;
}

export const isometric: Generator<P> = {
  id: "isometric",
  name: "Isometric Blocks",
  description: "A grid of isometric cubes and columns shaded light, mid and dark.",
  params,
  presets,
  render(p, size, rng) {
    const u = unit(size);
    const text = layoutText(p, size);

    const cols = Math.max(2, Math.round(p.gridSize));
    const rows = cols;
    const span = Math.min(size.w, size.h) * 0.72;
    const tileW = span / cols;
    const tileH = tileW * 0.5;
    const blockW = tileW * (1 - p.gap);
    const blockH = tileH * (1 - p.gap);
    const cx0 = size.w / 2;
    const cy0 = size.h * 0.45 - ((rows - 1) * tileH) / 2;
    const sw = p.outline ? Math.max(0.8, 0.15 * u) : 0;
    const strokeCol = p.bg === "#090a14" ? "#00f5d4" : p.bg;

    const shapes: string[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hUnits = range(rng, 0.4, p.maxHeight);
        const hPx = hUnits * u * 1.6;
        const x = cx0 + (c - r) * (tileW / 2);
        const y = cy0 + (c + r) * (tileH / 2);

        const top: [number, number][] = [
          [x, y - hPx - blockH / 2],
          [x + blockW / 2, y - hPx],
          [x, y - hPx + blockH / 2],
          [x - blockW / 2, y - hPx],
        ];
        const left: [number, number][] = [
          [x - blockW / 2, y - hPx],
          [x, y - hPx + blockH / 2],
          [x, y + blockH / 2],
          [x - blockW / 2, y],
        ];
        const right: [number, number][] = [
          [x, y - hPx + blockH / 2],
          [x + blockW / 2, y - hPx],
          [x + blockW / 2, y],
          [x, y + blockH / 2],
        ];

        shapes.push(
          poly(left, p.leftColor, strokeCol, sw),
          poly(right, p.rightColor, strokeCol, sw),
          poly(top, p.topColor, strokeCol, sw),
        );
      }
    }

    const defs = clearZonesMask("iso-clear", size, text.zones);
    return svgDoc(
      size,
      defs,
      rect(0, 0, size.w, size.h, `fill="${esc(p.bg)}"`) +
        `<g mask="url(#iso-clear)">${shapes.join("")}</g>` +
        text.svg,
    );
  },
};

import type { Generator, ParamSchema, Preset, Size } from "./types";
import { pick, range } from "./shared/rng";
import { esc, n, rect, smoothPath, svgDoc, unit } from "./shared/svg";
import { mix } from "./shared/color";
import { backgroundParams, type BackgroundParams } from "./shared/background";
import { freeRows } from "./shared/layout";
import { clearZonesMask, fontStack, layoutText, textParams, type TextParams } from "./shared/text";

type P = TextParams & BackgroundParams & {
  bg: string;
  ink: string;
  accent: string;
  view: string;
  scale: number;
  tilt: number;
  weight: number;
  tint: number;
  backdrop: string;
  dims: boolean;
  seed: number;
};

const params: ParamSchema<P> = {
  bg: { kind: "color", label: "Background", default: "#0e1013", group: "Colours", role: "bg" },
  ink: { kind: "color", label: "Lines", default: "#e6e8ec", group: "Colours", role: "fg" },
  accent: { kind: "color", label: "Accent", default: "#ff4a36", group: "Colours", role: "accent" },
  view: { kind: "select", label: "View", options: [{ value: "both", label: "Top and side" }, { value: "side", label: "Side" }, { value: "top", label: "Top" }], default: "both", group: "Car" },
  scale: { kind: "range", label: "Size", min: 0.5, max: 2, step: 0.05, default: 1, group: "Car" },
  tilt: { kind: "range", label: "Tilt", min: -60, max: 60, step: 1, default: 0, group: "Car", help: "Turns a single view. Top and side together stay level." },
  weight: { kind: "range", label: "Line weight", min: 0.4, max: 2.5, step: 0.1, default: 1, group: "Car" },
  tint: { kind: "range", label: "Body tint", min: 0, max: 0.3, step: 0.01, default: 0.05, group: "Car", help: "How much of the line colour shades the bodywork." },
  backdrop: { kind: "select", label: "Backdrop", options: [{ value: "none", label: "Plain" }, { value: "grid", label: "Drafting grid" }, { value: "flow", label: "Wind tunnel" }], default: "none", group: "Drawing" },
  dims: { kind: "toggle", label: "Dimensions", default: false, group: "Drawing" },
  seed: { kind: "seed", label: "Seed", default: 11 },
  ...backgroundParams(),
  ...textParams({ "text.none": true, "text.line1": "Find the *next* tenth.", "text.line2": "", "text.color": "#e6e8ec", "text.position": "bottom-left", "text.font": "grotesk", "text.size": 4 }),
};

const presets: Preset<P>[] = [
  { id: "night-session", title: "Night session", params: {} },
  { id: "wind-tunnel", title: "Wind tunnel", params: { bg: "#071a1f", ink: "#cfeef0", accent: "#35e0c2", view: "side", backdrop: "flow", seed: 4, "text.color": "#cfeef0", "text.position": "top-left" } },
  { id: "works-drawing", title: "Works drawing (light)", params: { bg: "#f3f0e8", ink: "#22303c", accent: "#d43d2a", backdrop: "grid", dims: true, tint: 0.03, seed: 19, "text.color": "#22303c" } },
  { id: "blueprint", title: "Blueprint", params: { bg: "#12397a", ink: "#dce9ff", accent: "#ffd166", backdrop: "grid", dims: true, seed: 7, "text.color": "#ffffff" } },
  { id: "overhead", title: "Overhead", params: { bg: "#000000", ink: "#f4f4f4", accent: "#ffb000", view: "top", tilt: 24, scale: 1.15, tint: 0.07, seed: 23 } },
  { id: "racing-green", title: "Racing green", params: { bg: "#0c2a1e", ink: "#efe6cf", accent: "#d9a441", view: "side", tint: 0.08, seed: 31, "text.color": "#efe6cf", "text.position": "top-left" } },
];

/* ---------- the car, in millimetres ----------
 * x runs from the nose (0) to the tail. The second number is the height above the ground in the
 * side view, or the distance from the centre line in the top view. Every pair is written "x,y" so
 * flip() can turn a path over. */

const LENGTH = 5430;
const NOSE_X = 62;
const WIDTH = 2000;
const HEIGHT = 965;
const FRONT_AXLE = 1000;
const REAR_AXLE = 4600;
const WHEEL_R = 360;

type Pt = readonly [number, number];

const flip = (d: string): string => d.replace(/,(-?[\d.]+)/g, (_, v: string) => `,${n(-Number(v))}`);
const both = (d: string): string => d + flip(d);

/** A thin tapered strut between two points: suspension arms, stalks and pylons. */
function strut(a: Pt, b: Pt, wa: number, wb: number): string {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l / 2, ny = dx / l / 2;
  const at = (q: Pt, w: number) => `${n(q[0] + nx * w)},${n(q[1] + ny * w)}`;
  return `M${at(a, wa)}L${at(b, wb)}L${at(b, -wb)}L${at(a, -wa)}Z`;
}

/** What the seed decides: small, legal-looking differences between one car and the next. */
interface Spec { nose: number; fin: boolean; spokes: number; flaps: number; louvres: number; pod: number; tail: number }

const specFrom = (rng: () => number): Spec => ({
  nose: Math.round(range(rng, 165, 225)),
  fin: rng() < 0.6,
  spokes: pick(rng, [7, 9, 10, 12]),
  flaps: pick(rng, [3, 4]),
  louvres: pick(rng, [5, 6, 7, 8]),
  pod: Math.round(range(rng, -40, 40)),
  tail: Math.round(range(rng, -30, 30)),
});

interface Pens {
  /** A filled body panel with a full-weight outline. */
  panel(d: string): string;
  /** An outline over a fill that is left open, so mirrored halves show no seam. */
  detail(d: string): string;
  accent(d: string): string;
  dark(d: string): string;
}

function wheelSide(cx: number, s: Spec, pens: Pens, circle: (r: number, cls: "tyre" | "line" | "accent" | "hub") => string): string {
  const spokes: string[] = [];
  for (let i = 0; i < s.spokes; i++) {
    const a = (i / s.spokes) * Math.PI * 2 + 0.2;
    const da = Math.PI / s.spokes / 2.6;
    const pt = (ang: number, r: number) => `${n(cx + Math.cos(ang) * r)},${n(-WHEEL_R + Math.sin(ang) * r)}`;
    spokes.push(`M${pt(a - da, 208)}L${pt(a - da * 0.8, 74)}M${pt(a + da, 208)}L${pt(a + da * 0.8, 74)}`);
  }
  return circle(WHEEL_R, "tyre") + circle(298, "accent") + circle(238, "line") + circle(212, "line") + pens.detail(spokes.join("")) + circle(66, "line") + circle(26, "hub");
}

function sideView(s: Spec, pens: Pens, circle: (cx: number, r: number, cls: "tyre" | "line" | "accent" | "hub") => string): string {
  const t = s.nose, q = s.pod, k = s.tail;
  const louvres = Array.from({ length: s.louvres }, (_, i) => {
    const x = 2960 + i * 88, y = 545 + q * 0.4 - i * 15;
    return `M${n(x)},${n(y)}L${n(x + 62)},${n(y - 88)}`;
  }).join("");
  const arms = [
    strut([FRONT_AXLE, 455], [1560, 535], 40, 8), strut([FRONT_AXLE, 270], [1580, 305], 40, 8), strut([FRONT_AXLE, 270], [520, 305], 40, 8),
    strut([REAR_AXLE, 470], [3990, 525], 40, 8), strut([REAR_AXLE, 260], [3960, 305], 40, 8),
  ].join("");
  const p = (d: string) => pens.panel(flip(d));
  const l = (d: string) => pens.detail(flip(d));
  return (
    // Behind the body: engine cover fin, driver, diffuser and rear wing pylon.
    (s.fin ? p(`M3250,900C3600,905 4050,880 4520,${835 + k}C4560,${830 + k} 4570,${800 + k} 4565,${770 + k}L4530,480L3600,600Z`) : "") +
    p("M2262,650C2250,790 2320,858 2412,858C2510,858 2560,790 2556,690L2520,600L2290,600Z") +
    l("M2262,735C2300,752 2350,752 2392,735L2400,690C2350,672 2300,672 2264,690") +
    p("M4300,60L4790,72C4960,120 5060,230 5110,400L4880,400Z") +
    p(strut([5010, 380], [5075, 800], 60, 34)) +
    // Monocoque, engine cover and airbox in one outline.
    p(
      `M62,${t}C66,${t + 42} 120,${t + 62} 220,${t + 86}C620,${t + 205} 1050,522 1500,582C1700,606 1850,628 1960,642L2090,655C2300,628 2500,640 2620,690C2680,722 2700,790 2716,850L2738,925C2752,962 2850,972 2960,955` +
      `C3400,888 3900,${680 + k} 4350,${540 + k}C4650,${450 + k} 4900,410 5120,392L5130,312C4850,262 4650,200 4450,110L1750,95C1620,112 1450,186 1200,222C800,240 420,${t - 20} 170,${t - 48}C100,${t - 54} 64,${t - 34} 62,${t}Z`,
    ) +
    l("M2738,925C2700,905 2690,840 2716,800C2760,800 2800,850 2806,960") +
    l(`M300,${t + 60}C800,${t + 130} 1300,420 1960,480L2300,500`) +
    l("M2840,760C3300,740 3800,600 4350,440C4600,375 4850,350 5120,345") +
    p(arms) +
    // Floor, its front fences, then the sidepod on top.
    p("M1750,52L1745,130C1750,240 1810,292 1930,300C1990,220 2070,140 2200,104L4270,100L4270,52Z") +
    l("M1850,60C1850,170 1900,240 1980,262M1960,60C1970,140 2010,190 2070,205M2200,104L2200,56") +
    p(`M2330,${606 + q}C2600,${628 + q} 3000,${612 + q} 3300,${560 + q}C3700,${488 + q} 4080,330 4330,190L4330,100L2860,100C2720,140 2580,250 2500,372C2430,376 2372,396 2330,424Z`) +
    l(`M2330,${606 + q}L2418,${582 + q}L2418,430L2330,424M2500,372C2900,420 3500,390 4330,190M2860,100C3000,190 3500,230 4050,150`) +
    l(louvres) +
    // Mirror, halo, antenna and camera pod.
    p("M1880,632C1960,705 2010,800 2115,842C2230,886 2490,880 2610,842C2712,805 2752,745 2775,672L2710,672C2690,728 2645,772 2572,794C2470,824 2300,826 2150,794C2065,764 2015,695 1962,642Z") +
    p("M2790,962L2800,1000L2900,1000L2925,958Z") +
    p("M2050,628L2084,668L2106,668L2084,628ZM2040,690C2036,724 2050,738 2080,738L2170,732L2178,668L2060,664C2046,666 2042,676 2040,690Z") +
    pens.accent(flip(`M420,${t + 142}C820,${t + 250} 1150,508 1500,552C1650,570 1780,588 1880,600`)) +
    // Front wing endplate with its flaps, and the rear wing.
    p("M140,72C136,128 165,168 262,196C420,238 600,292 790,318C814,320 822,306 818,282L784,72Z") +
    l("M190,112C400,112 600,160 806,214M250,92C460,88 640,112 796,150") +
    pens.accent(flip("M240,150C440,176 620,232 812,276")) +
    p(`M4790,890C4790,930 4804,945 4836,945L5392,945C5420,945 5430,930 5428,900C5420,760 5390,640 5330,560C5280,490 5236,430 5205,330L5070,330C5072,450 5046,520 4992,580C4900,664 4800,760 4790,890Z`) +
    l("M4826,800C4900,742 5060,752 5200,838C5060,816 4920,812 4826,800ZM5100,470C5150,500 5200,520 5270,520M4900,690L5388,690") +
    pens.accent(flip("M5160,846C5250,848 5340,884 5400,930C5310,918 5215,896 5160,846Z")) +
    p("M5085,372L5168,372L5168,306L5085,306Z") +
    [FRONT_AXLE, REAR_AXLE].map((cx) => wheelSide(cx, s, pens, (r, cls) => circle(cx, r, cls))).join("")
  );
}

/** A tyre from above: rounded shoulders, the tread edges and the wheel nut on the outer face. */
function tyreTop(cx: number, y0: number, y1: number, pens: Pens): string {
  const a = cx - WHEEL_R, b = cx + WHEEL_R, r = 62;
  const body = `M${a + r},${y0}L${b - r},${y0}C${b - 16},${y0} ${b},${y0 + 24} ${b},${y0 + r}L${b},${y1 - r}C${b},${y1 - 24} ${b - 16},${y1} ${b - r},${y1}L${a + r},${y1}C${a + 16},${y1} ${a},${y1 - 24} ${a},${y1 - r}L${a},${y0 + r}C${a},${y0 + 24} ${a + 16},${y0} ${a + r},${y0}Z`;
  const tread = `M${a + 6},${y0 + 46}L${b - 6},${y0 + 46}`;
  const band = `M${a + 6},${y1 - 46}L${b - 6},${y1 - 46}`;
  return pens.dark(both(body)) + pens.detail(both(tread)) + pens.accent(both(band));
}

function topView(s: Spec, pens: Pens): string {
  const q = s.pod;
  // Panels are drawn as two halves that meet on the centre line, left open so no seam shows there.
  const p = (d: string) => pens.panel(both(d));
  const l = (d: string) => pens.detail(both(d));
  // Front wing: the flap edges are blends of the leading and trailing edge curves.
  const lead: Pt[] = [[128, 60], [215, 330], [330, 650], [400, 940]];
  const trail: Pt[] = [[640, 130], [770, 380], [815, 690], [800, 940]];
  const edge = (f: number): string => {
    const c = lead.map((a, i) => `${n(a[0] + (trail[i]![0] - a[0]) * f)},${n(a[1] + (trail[i]![1] - a[1]) * f)}`);
    return `${c[0]}C${c[1]} ${c[2]} ${c[3]}`;
  };
  const flaps = Array.from({ length: s.flaps - 1 }, (_, i) => `M${edge(0.34 + (0.62 * i) / (s.flaps - 1))}`);
  const louvres = Array.from({ length: s.louvres }, (_, i) => {
    const x = 2820 + i * 92, y = 560 - i * 26 + q * 0.3;
    return `M${n(x)},${n(y)}L${n(x + 66)},${n(y - 118)}`;
  }).join("");
  const arms = [
    strut([960, 712], [640, 118], 28, 34), strut([960, 712], [1480, 190], 28, 34),
    strut([1060, 712], [820, 140], 24, 28), strut([1060, 712], [1620, 215], 24, 28),
    strut([1140, 712], [1240, 170], 20, 24),
    strut([4560, 612], [4060, 200], 28, 36), strut([4560, 612], [4860, 90], 28, 36),
    strut([4640, 612], [4240, 190], 24, 28), strut([4600, 612], [4600, 80], 44, 44),
  ].join("");
  return (
    p("M1750,0L1750,300C1790,540 1930,716 2160,762L3880,786C4060,786 4140,730 4190,640L4226,560L4980,545L5080,520L5080,0") +
    l("M1812,360C1900,500 2020,610 2240,690M1880,330C1970,450 2090,560 2290,640M2240,722L3860,744C3990,744 4070,700 4130,610M4700,540L4960,200M4850,540L5010,240") +
    p(`M128,0L${edge(0)}L800,940C815,690 770,380 640,130L640,0`) +
    l(flaps.slice(0, -1).join("")) +
    pens.accent(both(flaps[flaps.length - 1]!)) +
    p("M372,934L850,934C862,934 866,944 866,952C866,962 860,968 850,968L396,968C380,966 372,950 372,934Z") +
    p(arms) +
    p(`M2330,0L2330,${700 + q}C2336,${760 + q} 2400,${778 + q} 2490,${770 + q}C2900,${748 + q} 3200,${690 + q} 3500,${590 + q}C3850,470 4150,320 4450,240C4620,195 4820,170 5010,150L5010,0`) +
    l(`M2330,366L2425,392L2425,${672 + q}L2330,${700 + q}M2560,${700 + q}C2950,640 3500,470 4420,205`) +
    l(louvres) +
    p("M2040,318L2060,470L2084,470L2074,318ZM2010,470C2006,452 2020,440 2040,440L2120,446L2126,590C2100,604 2040,604 2020,590Z") +
    p("M62,0C62,66 96,92 180,102C600,122 1100,160 1500,212C1800,248 1950,300 2100,322C2350,346 2600,336 2760,296C2900,258 3100,212 3400,178C3900,128 4500,92 5140,70L5140,0") +
    l("M260,62C700,72 1200,96 1720,150") +
    pens.accent("M150,0L1700,0") +
    pens.dark(both("M1985,0C1985,90 2090,212 2250,232C2450,240 2600,220 2680,150L2700,0")) +
    l("M2100,0L2100,120C2130,136 2160,128 2170,104L2160,0") +
    p("M2262,0C2262,80 2320,128 2404,128C2494,128 2552,80 2552,0") +
    l("M2300,88C2330,60 2338,30 2338,0") +
    p("M2716,0L2712,104C2730,138 2850,130 2960,104C3200,64 4000,26 4600,0") +
    l("M2716,84C2770,84 2800,50 2800,0") +
    p("M1796,0L1796,26C1900,30 1960,62 2020,152C2080,250 2200,298 2400,303C2560,304 2680,298 2800,268L2788,212C2660,242 2540,248 2400,246C2240,242 2140,204 2080,122C2030,54 1990,20 1950,0") +
    p("M4900,0C4900,220 4866,400 4850,560L5400,560L5400,0") +
    l("M5130,0C5130,220 5112,400 5104,560M4990,0L4990,40L5180,40L5180,0") +
    pens.accent(both("M5190,0C5190,220 5176,400 5170,560")) +
    p("M4800,552L5415,552C5428,552 5432,560 5432,568C5432,578 5426,584 5415,584L4830,584C4808,584 4800,570 4800,552Z") +
    tyreTop(FRONT_AXLE, 700, 1000, pens) +
    tyreTop(REAR_AXLE, 602, 1000, pens)
  );
}

/* ---------- airflow ---------- */

/** Upper outline of the car in the side view, with a long wake behind it. */
const SIDE_ENV: Pt[] = [[-900, 0], [-300, 60], [250, 300], [900, 660], [1500, 690], [2100, 850], [2700, 1010], [3500, 980], [4300, 930], [4900, 1010], [5450, 1000], [6100, 800], [7200, 500], [9000, 240], [11500, 80]];
const TOP_ENV: Pt[] = [[-1100, 0], [-400, 260], [200, 860], [800, 1080], [1700, 1070], [2900, 1010], [4000, 1040], [4800, 1080], [5450, 960], [6200, 690], [7400, 380], [9200, 160], [11500, 40]];

/** Height of an outline at x, eased between its points. */
function envelope(env: Pt[], x: number): number {
  const i = env.findIndex((q) => q[0] > x);
  if (i <= 0) return 0;
  const [x0, y0] = env[i - 1]!, [x1, y1] = env[i]!;
  const t = (x - x0) / (x1 - x0);
  return y0 + (y1 - y0) * t * t * (3 - 2 * t);
}

/** Streamlines that part around the car: far lines stay nearly straight, near ones hug its outline. */
function flow(env: Pt[], levels: number[], reach: number, phase: number, side: 1 | -1): string {
  const step = 320, from = LENGTH / 2 - reach / 2 - step;
  const count = Math.ceil(reach / step) + 3;
  return levels
    .map((h, i) => smoothPath(Array.from({ length: count }, (_, j) => {
      const x = from + j * step;
      const wake = x > 5500 ? Math.sin(x / 420 + phase + i * 0.55) * Math.min(1, (x - 5500) / 900) * 45 * Math.exp(-h / 900) : 0;
      return [x, side * (Math.hypot(h, envelope(env, x)) + wake)] as const;
    })))
    .join("");
}

export const openWheel: Generator<P> = {
  id: "open-wheel",
  name: "Open Wheel",
  description: "A single-seater racing car in clean outline, from above and from the side: wings, halo, sidepods, suspension arms and spoked wheels, all drawn to one scale.",
  params,
  presets,
  trueBlack: { bg: ["bg"] },
  render(p, size, rng) {
    const u = unit(size);
    const spec = specFrom(rng);
    const phase = rng() * Math.PI * 2;
    const text = layoutText(p, size, { padding: 0.8 });
    const ink = esc(p.ink), accent = esc(p.accent);
    const panelFill = esc(mix(p.bg, p.ink, p.tint)), darkFill = esc(mix(p.bg, p.ink, p.tint * 0.35));

    // The car goes in the tallest band the quote and the lock-screen clock leave free.
    const free = freeRows(size.h, text.zones, size.w * 0.05, size.w * 0.95);
    const band = free.to - free.from > size.h * 0.25 ? free : { from: 0, to: size.h };
    const cy = (band.from + band.to) / 2;
    const bh = band.to - band.from;

    /** One view: car millimetres inside a moved, turned and scaled group. (x, y) is where its box centre lands. */
    const place = (view: "side" | "top", x: number, y: number, s: number, deg: number): string => {
      const w = Math.max(0.5, 0.17 * u * p.weight) / s;
      const pens: Pens = {
        panel: (d) => `<path d="${d}" fill="${panelFill}"/>`,
        dark: (d) => `<path d="${d}" fill="${darkFill}"/>`,
        detail: (d) => `<path d="${d}" stroke-width="${n(w * 0.55)}" stroke-opacity="0.72"/>`,
        accent: (d) => `<path d="${d}" stroke="${accent}" stroke-width="${n(w * 1.15)}"/>`,
      };
      const ring = (cx: number, r: number, cls: "tyre" | "line" | "accent" | "hub"): string =>
        `<circle cx="${cx}" cy="${-WHEEL_R}" r="${r}"` +
        (cls === "tyre" ? ` fill="${darkFill}"/>` : cls === "accent" ? ` stroke="${accent}" stroke-width="${n(w * 1.15)}"/>` : cls === "hub" ? ` fill="${ink}" stroke="none"/>` : ` stroke-width="${n(w * 0.7)}"/>`);
      // How far the ground and the airflow run to leave the canvas on both sides, along and across the car.
      const rad = (deg * Math.PI) / 180, co = Math.abs(Math.cos(rad)), si = Math.abs(Math.sin(rad));
      const reach = (size.w * co + size.h * si) / s, across = (size.w * si + size.h * co) / s;
      const single = p.view !== "both";
      const gap = Math.max(120, (2.6 * u) / s);
      const rows = Array.from({ length: single ? 30 : view === "top" ? 14 : 3 }, (_, i) => (i + 0.5) * gap * (1 + i * 0.035)).filter((h) => h < across);
      // With both views up, air only runs where it can't cross the other view: above the top one and close over the side one.
      const lines = p.backdrop !== "flow" || (!single && deg) ? "" : view === "side" ? flow(SIDE_ENV, rows, reach, phase, -1) : (single ? flow(TOP_ENV, rows, reach, phase, 1) : "") + flow(TOP_ENV, rows, reach, phase, -1);
      const air = lines && `<path d="${lines}" stroke-width="${n(w * 0.6)}" stroke-opacity="0.32"/>`;
      const road = view === "side" && single && !p["background.trueBlack"] ? `<path d="M${n(-reach)},0L${n(reach)},0L${n(reach)},${n(across)}L${n(-reach)},${n(across)}Z" fill="${panelFill}" stroke="none"/>` : "";
      const datum = view === "side"
        ? road + `<path d="M${n(single ? -reach : -260)},0L${n(single ? reach : LENGTH + 260)},0" stroke-width="${n(w * 0.7)}" stroke-opacity="0.6"/>`
        : `<path d="M${n(p.dims ? (-2 * u) / s : -260)},0L${LENGTH + 260},0" stroke-width="${n(w * 0.5)}" stroke-opacity="0.5" stroke-dasharray="${n(w * 14)} ${n(w * 4)} ${n(w * 2)} ${n(w * 4)}"/>`;
      const car = view === "side" ? sideView(spec, pens, ring) : topView(spec, pens);
      const oy = view === "side" ? HEIGHT / 2 : 0;
      return (
        `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)}) scale(${s.toFixed(5)}) translate(${-LENGTH / 2} ${n(oy)})" stroke-width="${n(w)}">` +
        air + datum + car + (p.dims ? dimensions(view, w, (1.25 * u) / s, u) : "") +
        `</g>`
      );
    };

    const dimensions = (view: "side" | "top", w: number, fs: number, unitPx: number): string => {
      const tick = fs * 0.45;
      const label = 1.25 * unitPx >= 5;
      const out: string[] = [], words: string[] = [];
      const across = (x0: number, x1: number, y: number, from: number, value: number) => {
        out.push(`M${n(x0)},${n(from)}L${n(x0)},${n(y + tick)}M${n(x1)},${n(from)}L${n(x1)},${n(y + tick)}M${n(x0)},${n(y)}L${n(x1)},${n(y)}M${n(x0 - tick)},${n(y + tick)}L${n(x0 + tick)},${n(y - tick)}M${n(x1 - tick)},${n(y + tick)}L${n(x1 + tick)},${n(y - tick)}`);
        if (label) words.push(`<text x="${n((x0 + x1) / 2)}" y="${n(y - fs * 0.5)}">${value}</text>`);
      };
      const down = (y0: number, y1: number, x: number, from: number, value: number) => {
        out.push(`M${n(from)},${n(y0)}L${n(x - tick)},${n(y0)}M${n(from)},${n(y1)}L${n(x - tick)},${n(y1)}M${n(x)},${n(y0)}L${n(x)},${n(y1)}M${n(x - tick)},${n(y0 + tick)}L${n(x + tick)},${n(y0 - tick)}M${n(x - tick)},${n(y1 + tick)}L${n(x + tick)},${n(y1 - tick)}`);
        if (label) words.push(`<text transform="translate(${n(x - fs * 0.5)} ${n((y0 + y1) / 2)}) rotate(-90)">${value}</text>`);
      };
      if (view === "side") {
        across(FRONT_AXLE, REAR_AXLE, 60 + fs * 2.2, 40, REAR_AXLE - FRONT_AXLE);
        across(NOSE_X, LENGTH, 60 + fs * 4.6, 40, LENGTH - NOSE_X);
      } else {
        down(-WIDTH / 2, WIDTH / 2, -fs * 2.8, FRONT_AXLE - WHEEL_R - 40, WIDTH);
      }
      return `<path d="${out.join("")}" stroke-width="${n(w * 0.5)}" stroke-opacity="0.7"/><g font-family="${esc(fontStack("mono"))}" font-size="${n(fs)}" text-anchor="middle" fill="${ink}" fill-opacity="0.8" stroke="none">${words.join("")}</g>`;
    };

    let car: string;
    if (p.view === "both") car = pair(size, p, band.from, bh, u, place);
    else {
      const view = p.view === "top" ? "top" : "side";
      // From above the car stands upright on a phone; the side view always lies along the ground.
      const deg = (view === "top" && size.h > size.w ? 90 : 0) + p.tilt;
      const a = (deg * Math.PI) / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
      const w = LENGTH, h = view === "top" ? WIDTH : HEIGHT;
      const s = Math.min((size.w * 0.84) / (w * c + h * sn), (bh * 0.8) / (w * sn + h * c)) * p.scale;
      // The side view stands on the ground, so it sits a little low and leaves the sky open.
      const low = view === "side" ? Math.max(0, bh - h * s) * 0.14 : 0;
      car = place(view, size.w / 2, cy + low, s, deg);
    }

    let grid = "";
    if (p.backdrop === "grid") {
      const g = 5 * u;
      const lines = (step: number, skip: number): string => {
        let d = "";
        for (let i = 1; i * step < size.w; i++) if (!skip || i % skip) d += `M${n(i * step)} 0V${size.h}`;
        for (let i = 1; i * step < size.h; i++) if (!skip || i % skip) d += `M0 ${n(i * step)}H${size.w}`;
        return d;
      };
      grid = `<path d="${lines(g / 5, 5)}" stroke-width="${n(0.04 * u)}" stroke-opacity="0.13"/><path d="${lines(g, 0)}" stroke-width="${n(0.06 * u)}" stroke-opacity="0.24"/>`;
    }

    const body =
      rect(0, 0, size.w, size.h, `fill="${esc(p.bg)}"`) +
      `<g fill="none" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${grid}<g mask="url(#ow-zones)">${car}</g></g>` +
      text.svg;
    return svgDoc(size, clearZonesMask("ow-zones", size, text.zones), body);
  },
};

/** Top view and side view together: stacked and lined up on a wide screen, upright over level on a phone. */
function pair(size: Size, p: P, top: number, bh: number, u: number, place: (view: "side" | "top", x: number, y: number, s: number, deg: number) => string): string {
  const cx = size.w / 2;
  if (size.h > size.w * 1.5) {
    const s2 = ((size.w * 0.84) / LENGTH) * Math.min(1, p.scale);
    const gap = 9 * u;
    const s1 = Math.min((bh * 0.8 - HEIGHT * s2 - gap) / LENGTH, (size.w * 0.8) / WIDTH) * p.scale;
    const y0 = top + (bh - (LENGTH * s1 + gap + HEIGHT * s2)) / 2;
    return place("top", cx, y0 + (LENGTH * s1) / 2, s1, 90) + place("side", cx, y0 + LENGTH * s1 + gap + (HEIGHT * s2) / 2, s2, 0);
  }
  const gapMm = 420;
  const total = WIDTH + gapMm + HEIGHT;
  const s = Math.min((size.w * 0.8) / LENGTH, (bh * (p.dims ? 0.74 : 0.78)) / total) * p.scale;
  const y0 = top + (bh - total * s) / 2 - (p.dims ? 2.4 * u : 0);
  return place("top", cx, y0 + (WIDTH * s) / 2, s, 0) + place("side", cx, y0 + (WIDTH + gapMm + HEIGHT / 2) * s, s, 0);
}

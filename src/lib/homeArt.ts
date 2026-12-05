/**
 * The painting at the top of the home page: Impasto's Sea Meadow presets, pre-rendered by
 * `npm run home:art` and repainted live by seed in the wall label. Shared by the script, the hero
 * and the label so their sizes and paths always agree.
 */
export const HOME_ART = {
  gen: "impasto",
  presets: { dark: "sea-meadow-dusk", light: "sea-meadow" },
  wide: { w: 1920, h: 1200 },
  wideSmall: { w: 1280, h: 800 },
  tall: { w: 900, h: 1950 },
  live: { wide: { w: 1600, h: 1000 }, tall: { w: 780, h: 1690 } },
  tallQuery: "(max-aspect-ratio: 2/3)",
} as const;

export type ArtTone = "day" | "dusk";
export type ArtShape = "wide" | "wide-1280" | "tall";
export type ArtExt = "avif" | "webp";

export const homeArtPath = (tone: ArtTone, shape: ArtShape, ext: ArtExt): string => `/home/sea-meadow-${tone}-${shape}.${ext}`;

/** Size budgets in bytes, checked by the script and the tests. */
export const HOME_ART_BUDGET = (shape: ArtShape, ext: ArtExt): number =>
  ext === "webp" ? 420_000 : shape === "tall" ? 160_000 : 260_000;

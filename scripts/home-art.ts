/**
 * The home page painting, pre-rendered with the real Impasto generator.
 *   npm run home:art   → public/home/sea-meadow-{day,dusk}-{wide,wide-1280,tall}.{avif,webp}
 * wide-1280 is resized from the 1920 render (not re-rendered), so the composition is identical.
 * Quality steps down by 5 (floor 40) until each file fits its budget.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { getGenerator, renderWallpaper, resolveParams } from "../src/generators";
import { HOME_ART, HOME_ART_BUDGET, homeArtPath, type ArtExt, type ArtShape, type ArtTone } from "../src/lib/homeArt";
import { svgToPngBuffer } from "../src/lib/server/rasterize";

const gen = getGenerator(HOME_ART.gen);
if (!gen) throw new Error(`Unknown generator ${HOME_ART.gen}`);

async function encode(png: Buffer, shape: ArtShape, ext: ArtExt): Promise<{ buf: Buffer; quality: number }> {
  const budget = HOME_ART_BUDGET(shape, ext);
  let quality = ext === "avif" ? 55 : 80;
  for (;;) {
    const img = sharp(png);
    const buf = await (ext === "avif" ? img.avif({ quality, effort: 6 }) : img.webp({ quality, effort: 6 })).toBuffer();
    if (buf.length <= budget || quality <= 40) {
      if (buf.length > budget) throw new Error(`${shape}.${ext} is ${buf.length} bytes at quality ${quality}, over the ${budget} budget`);
      return { buf, quality };
    }
    quality -= 5;
  }
}

async function save(png: Buffer, tone: ArtTone, shape: ArtShape): Promise<void> {
  for (const ext of ["avif", "webp"] as const) {
    const { buf, quality } = await encode(png, shape, ext);
    const file = `public${homeArtPath(tone, shape, ext)}`;
    writeFileSync(file, buf);
    console.log(`✓ ${file}  ${(buf.length / 1024).toFixed(0)} KB  q${quality}`);
  }
}

mkdirSync("public/home", { recursive: true });
const tones: [ArtTone, string][] = [
  ["day", HOME_ART.presets.light],
  ["dusk", HOME_ART.presets.dark],
];
for (const [tone, preset] of tones) {
  const params = resolveParams(gen, preset, { "text.none": true });
  for (const shape of ["wide", "tall"] as const) {
    const size = HOME_ART[shape];
    const svg = renderWallpaper(gen, params, size);
    console.log(`${tone} ${shape} ${size.w}×${size.h}: ${(svg.match(/<path/g) ?? []).length} paths, SVG ${(svg.length / 1024).toFixed(0)} KB`);
    const png = svgToPngBuffer(svg);
    await save(png, tone, shape);
    if (shape === "wide") await save(await sharp(png).resize(HOME_ART.wideSmall.w, HOME_ART.wideSmall.h).png().toBuffer(), tone, "wide-1280");
  }
}

import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { getGenerator, resolveParams } from "@/generators";
import { HOME_ART, HOME_ART_BUDGET, homeArtPath, type ArtExt, type ArtShape, type ArtTone } from "@/lib/homeArt";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p: string): string => readFileSync(join(root, p), "utf8");

describe("home page painting", () => {
  const impasto = getGenerator("impasto")!;

  it("has both Sea Meadow presets on Impasto, sharing one seed", () => {
    const ids = impasto.presets.map((p) => p.id);
    expect(ids).toContain(HOME_ART.presets.dark);
    expect(ids).toContain(HOME_ART.presets.light);
    const day = resolveParams(impasto, HOME_ART.presets.light);
    const dusk = resolveParams(impasto, HOME_ART.presets.dark);
    expect(day.scene).toBe("meadow");
    expect(dusk.scene).toBe("meadow");
    expect(day.seed).toBe(dusk.seed);
  });

  const files: [ArtTone, ArtShape, ArtExt][] = (["day", "dusk"] as const).flatMap((tone) =>
    (["wide", "wide-1280", "tall"] as const).flatMap((shape) => (["avif", "webp"] as const).map((ext): [ArtTone, ArtShape, ArtExt] => [tone, shape, ext])),
  );

  it.each(files)("%s %s %s is rendered and under budget", (tone, shape, ext) => {
    const file = join(root, "public", homeArtPath(tone, shape, ext));
    expect(existsSync(file), `${file} is missing: run npm run home:art`).toBe(true);
    expect(statSync(file).size).toBeLessThanOrEqual(HOME_ART_BUDGET(shape, ext));
  });
});

describe("home page copy", () => {
  const sources = ["src/app/page.tsx", "src/components/HomeHero.tsx", "src/components/PaintingLabel.tsx"];

  it.each(sources)("%s has no em or en dashes and no <em>", (p) => {
    const src = read(p);
    expect(src).not.toMatch(/[–—]/);
    expect(src).not.toContain("<em>");
  });

  it("keeps the h1", () => {
    expect(read("src/components/HomeHero.tsx")).toContain("Wallpapers grown from a seed.");
  });
});

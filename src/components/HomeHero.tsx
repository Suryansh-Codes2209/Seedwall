import Link from "next/link";
import { GENERATORS, getGenerator, resolveParams } from "@/generators";
import { HOME_ART, homeArtPath, type ArtTone } from "@/lib/homeArt";
import { initialState, studioHref } from "@/lib/studioState";
import { PaintingLabel } from "./PaintingLabel";

const ALT: Record<ArtTone, string> = {
  dusk: "A palette-knife painting of a meadow above the sea at dusk, drawn by Seedwall's Impasto generator.",
  day: "A palette-knife painting of a meadow above the sea by day, drawn by Seedwall's Impasto generator.",
};

/**
 * One theme's painting. The hidden theme's <picture> is display: none, and with loading="lazy" the
 * browser never fetches it (the pattern from Next's image docs, "Theme detection"), so only the
 * active painting downloads. fetchPriority keeps it first in line as the LCP image.
 */
function Art({ tone }: { tone: ArtTone }) {
  const wide = (ext: "avif" | "webp") =>
    `${homeArtPath(tone, "wide-1280", ext)} ${HOME_ART.wideSmall.w}w, ${homeArtPath(tone, "wide", ext)} ${HOME_ART.wide.w}w`;
  return (
    <picture className={`art art-${tone}`}>
      <source media={HOME_ART.tallQuery} type="image/avif" srcSet={homeArtPath(tone, "tall", "avif")} />
      <source media={HOME_ART.tallQuery} type="image/webp" srcSet={homeArtPath(tone, "tall", "webp")} />
      <source type="image/avif" srcSet={wide("avif")} sizes="100vw" />
      <source type="image/webp" srcSet={wide("webp")} sizes="100vw" />
      {/* eslint-disable-next-line @next/next/no-img-element -- pre-rendered art with art direction; no optimiser needed */}
      <img
        src={homeArtPath(tone, "wide", "webp")}
        width={HOME_ART.wide.w}
        height={HOME_ART.wide.h}
        alt={ALT[tone]}
        loading="lazy"
        fetchPriority="high"
        decoding="async"
      />
    </picture>
  );
}

/** The home hero: the page is a Seedwall painting, with the copy and a wall label floating on it. */
export function HomeHero() {
  const gen = getGenerator(HOME_ART.gen);
  const presets = HOME_ART.presets;
  const seed = Number(gen ? resolveParams(gen, presets.dark).seed : 1);
  const hrefs = { dark: studioHref(initialState(HOME_ART.gen, presets.dark)), light: studioHref(initialState(HOME_ART.gen, presets.light)) };
  return (
    <section className="painted" aria-labelledby="hero-h">
      <div className="painted-art">
        <Art tone="dusk" />
        <Art tone="day" />
      </div>
      <div className="container painted-copy">
        <h1 id="hero-h">Wallpapers grown from a seed.</h1>
        <p className="painted-lead">
          Seedwall draws wallpapers with code, not AI. Pick one of {GENERATORS.length} looks, change the colours, add a line of your own, and
          download it at the exact size of your screen.
        </p>
        <div className="hero-actions">
          <Link className="btn btn-primary btn-lg" href="/studio">Open the studio</Link>
          <Link className="btn btn-lg painted-second" href="/gallery">Browse the gallery</Link>
        </div>
        <p className="painted-note">Free, open source, no account.</p>
      </div>
      <div className="container painted-foot">
        <PaintingLabel defaultSeed={seed} defaultHrefs={hrefs} />
      </div>
    </section>
  );
}

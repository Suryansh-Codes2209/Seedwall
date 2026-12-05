import type { Metadata } from "next";
import { Young_Serif } from "next/font/google";
import Link from "next/link";
import { GalleryGrid } from "@/components/GalleryGrid";
import { GitHubForm } from "@/components/GitHubForm";
import { HomeHero } from "@/components/HomeHero";
import { LiveThumb } from "@/components/LiveThumb";
import { LookTile } from "@/components/LookTile";
import { SeedJump } from "@/components/SeedJump";
import { NEW_GENERATORS } from "@/config/site";
import { GENERATORS, getGenerator, resolveParams } from "@/generators";
import { THEMES } from "@/generators/shared/themes";
import { getDriveItems, getSampleItems } from "@/lib/galleryData";
import { SEED_MAX, dailySeed, isoDate, wallpaperFromSeed } from "@/lib/seed";

export const revalidate = 3600;

// Title, description and share card come from the root layout; only the canonical is set here,
// so routes without their own metadata no longer inherit a canonical that points at the home page.
export const metadata: Metadata = { alternates: { canonical: "/" } };

// The display face (Young Serif) for the home page only, so they preload on / alone. Body text stays Schibsted Grotesk.
const display = Young_Serif({ subsets: ["latin"], weight: "400", variable: "--font-display", display: "swap" });

const LONG_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const ELSEWHERE = [
  { href: "/mac", title: "Mac menu bar", text: "A small app that sets a new wallpaper every morning, at each screen's own resolution." },
  { href: "/claude", title: "Claude", text: "A connector and a Claude Code plugin that make hero backgrounds, share images and banners from a chat." },
  { href: "/live", title: "Live wallpapers", text: "Moving 3D scenes drawn in WebGL, to play full screen or export as a loop." },
  { href: "/daily", title: "Daily, on any device", text: "Shortcuts for iPhone and iPad, Tasker for Android, a script for Windows and cron for Linux." },
];

/** Spans for the uneven hang: a wide, a middle and a narrow, then the other way round. */
const HANG = ["span-5", "span-4", "span-3", "span-3", "span-4", "span-5"];

export default async function HomePage() {
  const drive = await getDriveItems();
  // A mix: with-text desktop mats from the pack, then a generated sample per generator.
  const featured = [
    ...drive.filter((i) => !i.hasTextFree && i.presetId?.endsWith("-bold")).slice(0, 4),
    ...drive.filter((i) => i.height > i.width && !i.hasTextFree).slice(0, 2),
    // One desktop sample of each new look, then the older generators.
    ...NEW_GENERATORS.flatMap((id) => getSampleItems().filter((i) => i.generator === id && i.width > i.height).slice(0, 1)),
  ].slice(0, 8);
  const looks = NEW_GENERATORS.slice(0, 6).flatMap((id) => getGenerator(id) ?? []);
  const today = new Date();
  const daily = wallpaperFromSeed(dailySeed(isoDate(today)));
  const dailyGen = getGenerator(daily.gen);
  const dailyPreset = dailyGen?.presets.find((p) => p.id === daily.preset);
  const neighbours = [-2, -1, 1, 2].map((d) => Math.min(SEED_MAX, Math.max(1, daily.seed + d))).filter((n, i, all) => n !== daily.seed && all.indexOf(n) === i);
  const N = GENERATORS.length;
  const impasto = getGenerator("impasto");
  const knife = impasto ? resolveParams(impasto, "harbour-dusk", { "text.none": true }) : undefined;

  return (
    <div className={`home ${display.variable}`}>
      <HomeHero />

      <section className="container home-section home-what" aria-labelledby="what-h">
        <h2 id="what-h">A free, open-source wallpaper generator.</h2>
        <div className="home-what-body">
          <p>
            {N} generative looks, each drawn by code from a seed, not by AI. They range from drafting-table cutting mats and flow fields to
            black holes and the shapes sound makes in sand. Pick your colours or one of {THEMES.length} editor themes, add a quote or leave it
            out, and download a PNG at your screen&apos;s exact size.
          </p>
          <p className="home-links">
            <Link href="/studio">Open the studio</Link>
            <Link href="/generators">See every look</Link>
          </p>
        </div>
      </section>

      <section className="container home-section home-seeds" aria-labelledby="seeds-h">
        <div className="home-seeds-copy">
          <h2 id="seeds-h">Every number is a wallpaper.</h2>
          <p>
            Seeds run from 1 to 999999. Each one picks a look, a palette and a layout, and gives the same wallpaper to everyone. Today&apos;s
            is <span className="mono">{daily.seed}</span>.
          </p>
          <SeedJump />
        </div>
        <figure className="home-today">
          <Link className="home-today-art" href={`/s/${daily.seed}`} aria-label={`Open seed ${daily.seed}`}>
            <LiveThumb gen={daily.gen} params={daily.params} w={1600} h={1000} label={`Today's wallpaper, seed ${daily.seed}`} />
          </Link>
          <figcaption>
            <span>
              Seed <span className="mono">{daily.seed}</span>, {LONG_DATE.format(today)}. {dailyGen?.name ?? daily.gen}
              {dailyPreset ? `, ${dailyPreset.title}` : ""}.
            </span>
            <Link href={`/s/${daily.seed}`}>Open seed {daily.seed}</Link>
          </figcaption>
        </figure>
        <div className="home-strip">
          <h3>The numbers either side of it</h3>
          <ul>
            {neighbours.map((n) => {
              const wp = wallpaperFromSeed(n);
              return (
                <li key={n}>
                  <Link href={`/s/${n}`}>
                    <LiveThumb gen={wp.gen} params={wp.params} w={800} h={500} label={`Wallpaper for seed ${n}`} />
                    <span className="mono">Seed {n}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section id="generators" className="container home-section home-looks" aria-labelledby="looks-h">
        <div className="home-head">
          <h2 id="looks-h">{N} looks, from cutting mats to black holes.</h2>
          <p>Each look is one TypeScript file that turns a few parameters and a seed into an SVG. These six are the newest.</p>
        </div>
        <div className="look-hang">
          {looks.map((g, i) => (
            <LookTile key={g.id} gen={g} className={HANG[i]} />
          ))}
        </div>
        <div className="look-index-wrap">
          <h3>All {N}, by name</h3>
          <ul className="look-index">
            {GENERATORS.map((g) => (
              <li key={g.id}>
                <Link href={`/generators/${g.id}`}>{g.name}</Link>
              </li>
            ))}
          </ul>
          <Link className="home-more" href="/generators">See them all with samples</Link>
        </div>
      </section>

      <section className="container home-section home-own" aria-labelledby="own-h">
        <h2 id="own-h">Start from something of yours.</h2>
        <div className="home-own-grid">
          <div className="home-own-col">
            <Link className="home-own-art" href="/paint" tabIndex={-1} aria-hidden="true">
              <LiveThumb gen="impasto" params={knife} w={1600} h={1000} label="A harbour at dusk in palette-knife strokes" />
            </Link>
            <h3>A photo, repainted with a palette knife</h3>
            <p>
              Drop in a photo and the knife that painted the top of this page lays it down in thick strokes, at any screen size. It runs in your
              browser, so the photo is never uploaded.
            </p>
            <Link className="btn" href="/paint">Paint a photo</Link>
          </div>
          <div className="home-own-col">
            <div className="home-own-art">
              <LiveThumb gen="contributions" preset="skyline" w={1600} h={1000} label="A contribution graph drawn as a neon skyline" />
            </div>
            <h3 id="personal-h">Your year of commits</h3>
            <p>
              Type a GitHub username. Seedwall reads the public contribution graph and recent commits and draws them as a grid, a 3D skyline or
              a branch graph. You get a link to share.
            </p>
            <GitHubForm />
          </div>
        </div>
      </section>

      <section className="container home-section home-downloads" aria-labelledby="featured-h">
        <div className="home-head home-head-row">
          <div>
            <h2 id="featured-h">Ready to download</h2>
            <p>The Cutting Mat pack from Google Drive, and a sample of each new look. Click one to download it.</p>
          </div>
          <Link className="home-more" href="/gallery">See all {drive.length + getSampleItems().length}</Link>
        </div>
        <GalleryGrid compact items={featured} generators={GENERATORS.map((g) => ({ id: g.id, name: g.name }))} />
      </section>

      <section className="container home-section home-elsewhere" aria-labelledby="elsewhere-h">
        <h2 id="elsewhere-h">Other places it runs</h2>
        <ul className="elsewhere">
          {ELSEWHERE.map((e) => (
            <li key={e.href}>
              <Link href={e.href}>{e.title}</Link>
              <p>{e.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { HOME_ART } from "@/lib/homeArt";
import { parseSeed, randomSeed } from "@/lib/seed";

type Theme = "dark" | "light";
interface Layer { key: number; url: string; seed: number; theme: Theme }

const themeNow = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

/**
 * The gallery wall label under the home painting. Typing a seed repaints the page: the same
 * Impasto preset is rendered in the worker at the new seed, turned into a blob image and wiped in
 * over the pre-rendered art. Nothing is written to the URL or to storage.
 */
export function PaintingLabel({ defaultSeed, defaultHrefs }: { defaultSeed: number; defaultHrefs: Record<Theme, string> }) {
  const id = useId();
  const [value, setValue] = useState(String(defaultSeed));
  const [layers, setLayers] = useState<Layer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [theme, setTheme] = useState<Theme>("dark");
  const [href, setHref] = useState<{ seed: number; theme: Theme; url: string } | null>(null);
  const request = useRef(0);
  const live = useRef<number | null>(null);
  const urls = useRef(new Set<string>());

  async function paint(seed: number, t: Theme) {
    const ticket = ++request.current;
    setBusy(true);
    setError("");
    try {
      const [{ renderSvgAsync }, { getGenerator, resolveParams }, { initialState, studioHref }] = await Promise.all([
        import("@/lib/renderAsync"),
        import("@/generators"),
        import("@/lib/studioState"),
      ]);
      const gen = getGenerator(HOME_ART.gen);
      if (!gen) throw new Error("missing generator");
      const preset = HOME_ART.presets[t];
      const params = resolveParams(gen, preset, { seed, "text.none": true });
      const size = window.matchMedia(HOME_ART.tallQuery).matches ? HOME_ART.live.tall : HOME_ART.live.wide;
      const svg = await renderSvgAsync(HOME_ART.gen, params, size.w, size.h);
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      urls.current.add(url);
      const img = new Image();
      img.src = url;
      await img.decode();
      if (ticket !== request.current) {
        URL.revokeObjectURL(url);
        urls.current.delete(url);
        return;
      }
      live.current = seed;
      setLayers((prev) => [...prev, { key: ticket, url, seed, theme: t }]);
      const base = initialState(HOME_ART.gen, preset);
      setHref({ seed, theme: t, url: studioHref({ ...base, params: { ...base.params, ...params } }) });
      setStatus(`Seed ${seed} painted.`);
    } catch {
      if (ticket === request.current) setError("That painting could not be drawn. Try another seed.");
    } finally {
      if (ticket === request.current) setBusy(false);
    }
  }

  // Theme is the time of day: follow the toggle, and repaint a live seed in the other palette.
  useEffect(() => {
    setTheme(themeNow());
    const mo = new MutationObserver(() => {
      const t = themeNow();
      setTheme(t);
      if (live.current !== null) void paint(live.current, t);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const owned = urls.current;
    return () => {
      mo.disconnect();
      request.current++;
      for (const u of owned) URL.revokeObjectURL(u);
      owned.clear();
    };
  }, []);

  /** The newest layer has finished its wipe: drop and free the ones under it. */
  function settle(key: number) {
    setLayers((prev) => {
      const keep = prev.filter((l) => l.key >= key);
      for (const l of prev) if (l.key < key) {
        URL.revokeObjectURL(l.url);
        urls.current.delete(l.url);
      }
      return keep;
    });
  }

  function submit(raw: string) {
    const seed = parseSeed(raw.trim());
    if (seed === null) {
      setError("Type a whole number from 1 to 999999.");
      setStatus("");
      return;
    }
    void paint(seed, themeNow());
  }

  const shown = layers.at(-1);
  const studio = href && shown && href.seed === shown.seed && href.theme === theme ? href.url : defaultHrefs[theme];

  return (
    <>
      <div className="painted-live" aria-hidden="true">
        {layers.map((l) => (
          // eslint-disable-next-line @next/next/no-img-element -- a blob: URL of a painting drawn in the browser
          <img key={l.key} className="painted-live-img" src={l.url} alt="" onAnimationEnd={() => settle(l.key)} />
        ))}
      </div>
      <form
        className="wall-label"
        aria-labelledby={`${id}-t`}
        onSubmit={(e) => {
          e.preventDefault();
          submit(value);
        }}
      >
        <p className="wl-title" id={`${id}-t`}>
          <span className="when-dark">Sea meadow, at dusk</span>
          <span className="when-light">Sea meadow, by day</span>
        </p>
        <p className="wl-body">This page is a Seedwall wallpaper, painted in knife strokes by the Impasto generator.</p>
        <div className="wl-row">
          <label className="wl-field-label" htmlFor={`${id}-s`}>Seed</label>
          <input
            id={`${id}-s`}
            className="input mono wl-input"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-describedby={`${id}-h ${id}-m`}
            aria-invalid={error ? true : undefined}
          />
          <button type="submit" className="btn btn-sm btn-primary wl-go" disabled={busy}>{busy ? "Painting…" : "Repaint"}</button>
          <button
            type="button"
            className="btn btn-sm btn-ghost wl-random"
            disabled={busy}
            onClick={() => {
              const s = String(randomSeed());
              setValue(s);
              submit(s);
            }}
          >
            Random seed
          </button>
        </div>
        <p className="wl-help" id={`${id}-h`}>Any whole number from 1 to 999999 paints it differently.</p>
        <p className={`wl-status${error ? " form-error" : ""}`} id={`${id}-m`} aria-live="polite">{error || status}</p>
        <Link className="wl-link" href={studio}>Use it as your wallpaper</Link>
      </form>
    </>
  );
}

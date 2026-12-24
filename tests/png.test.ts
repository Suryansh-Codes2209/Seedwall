import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { loadSvg } from "pigment-render/svg";
import sharp from "sharp";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as daily } from "@/app/api/daily/route";
import { GET as render } from "@/app/api/render/route";
import { GET as seed } from "@/app/api/s/[seed]/route";
import { GENERATORS } from "@/generators";
import { MAX_STRIPS, PNG_MARGINS, isPngRequest, planPng, renderStrip, routePng, type PngDeps } from "@/lib/worker/png";
import { warmUp } from "@/lib/worker/warmUp";

const ORIGIN = "https://seedwall.test";
const FONT_DIR = join(process.cwd(), "public", "fonts");
const latin = readdirSync(FONT_DIR).filter((f) => f.endsWith(".ttf") && !f.startsWith("Tiro")).sort();

let api: PngDeps["api"];
beforeAll(async () => {
  api = await loadSvg();
  warmUp(api, latin.map((f) => new Uint8Array(readFileSync(join(FONT_DIR, f))).buffer));
});
afterEach(() => vi.restoreAllMocks());

/** The real API routes, as the loopback to the site reaches them. */
async function site(req: Request): Promise<Response> {
  const { pathname } = new URL(req.url);
  if (pathname === "/api/render") return render(req);
  if (pathname === "/api/daily") return daily(req);
  return seed(req, { params: Promise.resolve({ seed: pathname.split("/").pop()! }) });
}

function setup(over: Partial<PngDeps> & { site?: typeof site } = {}) {
  const stored = new Map<string, Response>();
  const pending: Promise<unknown>[] = [];
  const siteFn = vi.fn(over.site ?? site);
  const deps = {
    api: "api" in over ? over.api : api,
    plan: vi.fn((r: Request) => planPng(api, r, siteFn)),
    strip: vi.fn(over.strip ?? ((r: Request) => renderStrip(api, r))),
    cache: {
      match: vi.fn(async (k: string) => stored.get(k)?.clone()),
      put: vi.fn(async (k: string, r: Response) => void stored.set(k, new Response(await r.arrayBuffer(), r))),
    },
    waitUntil: (p: Promise<unknown>) => void pending.push(p),
    fixedLength: () => new TransformStream<Uint8Array, Uint8Array>(),
  };
  const get = (path: string, init?: RequestInit, env: { PNG_ORIGIN?: string } = {}) => routePng(new Request(ORIGIN + path, init), env, deps);
  return { deps, site: siteFn, get, stored, settle: () => Promise.all(pending) };
}

async function expectNotice(res: Response | undefined, path: string) {
  expect(res?.status).toBe(503);
  const svg = new URL(ORIGIN + path);
  svg.searchParams.set("format", "svg");
  expect(res!.headers.get("Retry-After")).toBe("86400");
  expect(res!.headers.get("Cache-Control")).toBe("no-store");
  expect(res!.headers.get("Link")).toBe(`<${svg}>; rel="alternate"; type="image/svg+xml"`);
  expect(await res!.text()).toBe(`PNG export is paused while Seedwall moves to Pigment, its new renderer. PNGs will be back soon.\nUntil then, here is the same image as SVG: ${svg}\n`);
}

describe("PNG requests on Cloudflare", () => {
  it("picks out the image API's PNG requests", async () => {
    for (const p of ["/api/render?g=nebula", "/api/daily", "/api/s/42/", "/api/u/octocat?look=grid", "/api/s/42?format=png"]) expect(isPngRequest(new URL(ORIGIN + p))).toBe(true);
    for (const p of ["/", "/s/42", "/api/generators", "/api/s/42?format=svg", "/api/daily?format=json"]) expect(isPngRequest(new URL(ORIGIN + p))).toBe(false);
    const { get } = setup();
    expect(await get("/api/s/42?format=svg")).toBeUndefined();
    expect(await get("/api/s/42", { method: "POST" })).toBeUndefined();
  });

  it("lists only looks that exist", () => {
    const ids = GENERATORS.map((g) => g.id);
    for (const id of Object.keys(PNG_MARGINS)) expect(ids).toContain(id);
  });

  it.each(Object.keys(PNG_MARGINS))("serves %s as a PNG that matches resvg", async (id) => {
    const { deps, site: madeSvg, get, settle } = setup();
    const path = `/api/render?g=${id}&w=1200&h=630`;
    const res = (await get(path))!;
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(res.headers.get("Content-Disposition")).toBe(`inline; filename="seedwall-${id}.png"`);
    const png = Buffer.from(await res.arrayBuffer());
    await settle();
    expect(png.length).toBe(Number(res.headers.get("Content-Length")));
    expect(png.length).toBeLessThan(500_000);
    expect(deps.strip.mock.calls.length).toBeLessThanOrEqual(MAX_STRIPS);

    const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([1200, 630]);
    const svg = await (await site(new Request(`${ORIGIN}${path}&format=svg`))).text();
    const ref = new Resvg(svg, { font: { fontFiles: latin.map((f) => join(FONT_DIR, f)), loadSystemFonts: false, defaultFontFamily: "Inter" }, shapeRendering: 2, textRendering: 1 }).render().pixels;
    let sum = 0;
    for (let i = 0; i < 1200 * 630; i++) for (let c = 0; c < 3; c++) sum += (ref[4 * i + c]! - data[3 * i + c]!) ** 2;
    const psnr = sum === 0 ? Infinity : 10 * Math.log10(255 ** 2 / (sum / (1200 * 630 * 3)));
    expect(psnr).toBeGreaterThan(55);
  });

  it("answers a repeat from the cache, and HEAD without rendering", async () => {
    const { deps, site: madeSvg, get, settle } = setup();
    const path = "/api/render?g=minimal-type&w=640&h=360";
    const head = (await get(path, { method: "HEAD" }))!;
    expect(head.status).toBe(200);
    expect(head.body).toBeNull();
    expect(deps.strip).not.toHaveBeenCalled();

    const first = Buffer.from(await (await get(path))!.arrayBuffer());
    await settle();
    madeSvg.mockClear();
    deps.strip.mockClear();
    const again = (await get(path))!;
    expect(Buffer.from(await again.arrayBuffer()).equals(first)).toBe(true);
    expect(again.headers.get("Cache-Control")).toContain("s-maxage=604800");
    expect(madeSvg).not.toHaveBeenCalled();
    expect(deps.strip).not.toHaveBeenCalled();
  });

  it("works out a seed's look from the SVG", async () => {
    const { deps, site: madeSvg, get, settle } = setup();
    const served = new Set<number>();
    for (let n = 1; n <= 12; n++) {
      const { gen } = (await (await site(new Request(`${ORIGIN}/api/s/${n}?format=json`))).json()) as { gen: string };
      const res = (await get(`/api/s/${n}?w=320&h=180`))!;
      if (!Object.hasOwn(PNG_MARGINS, gen)) expect(res.status).toBe(503);
      served.add(res.status);
      await res.arrayBuffer();
    }
    await settle();
    expect(served).toEqual(new Set([200, 503]));
    expect(deps.cache.put).toHaveBeenCalled();
  });
});

describe("the 503 notice", () => {
  it("draws at 1512x982 when the link gives no size, and at the size it gives otherwise", async () => {
    const { get, settle } = setup();
    for (const [path, w, h] of [["/api/render?g=ascent", 1512, 982], ["/api/render?g=ascent&w=800&h=600", 800, 600], ["/api/render?g=minimal-type&d=iphone-none&w=640&h=480", 640, 480]] as const) {
      const res = await get(path);
      expect(res?.status, path).toBe(200);
      const meta = await sharp(Buffer.from(await res!.arrayBuffer())).metadata();
      expect([meta.width, meta.height], path).toEqual([w, h]);
    }
    await settle();
    // The notice still links to the full-size SVG.
    await expectNotice(await get("/api/render?g=nebula"), "/api/render?g=nebula");
  });

  it("answers looks that are not listed, without making the SVG", async () => {
    const { deps, site: madeSvg, get } = setup();
    for (const path of ["/api/render?g=nebula&w=1200&h=630", "/api/render?g=nope", "/api/render?g=toString"]) await expectNotice(await get(path), path);
    expect(madeSvg).not.toHaveBeenCalled();
  });

  it("answers what Pigment turns down (too big, Hindi text), and errors from the site", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { deps, site: madeSvg, get } = setup();
    const x = Buffer.from(JSON.stringify({ title: "नमस्ते" })).toString("base64url");
    for (const [path, why] of [
      ["/api/render?g=truchet&w=6144&h=3456", "svg budget"],
      // Cheap to draw, but too many pixels to compress.
      ["/api/render?g=minimal-type&w=3024&h=1964", "over budget"],
      [`/api/render?g=blueprint&w=1200&h=630&x=${x}`, "unsupported"],
    ] as const) {
      await expectNotice(await get(path), path);
      expect(warn.mock.lastCall![0]).toContain(why);
    }
    await expectNotice(await get("/api/s/abc"), "/api/s/abc");
    expect(deps.strip).not.toHaveBeenCalled();
    expect(deps.cache.put).not.toHaveBeenCalled();
  });

  it.each([
    ["throws", () => Promise.reject(new Error("exceededCpu"))],
    ["answers 500", async () => new Response("no", { status: 500 })],
    ["answers without a strip", async () => new Response("no")],
  ])("answers when one strip %s", async (_, bad) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let n = 0;
    const { deps, site: madeSvg, get } = setup({ strip: (r) => (++n === 2 ? bad() : renderStrip(api, r)) });
    const path = "/api/render?g=blueprint&w=1200&h=630";
    await expectNotice(await get(path), path);
    expect(n).toBeGreaterThan(1);
    expect(deps.cache.put).not.toHaveBeenCalled();
  });

  it("answers when Pigment did not load", async () => {
    const { deps, site: madeSvg, get } = setup({ api: undefined });
    await expectNotice(await get("/api/render?g=blueprint"), "/api/render?g=blueprint");
    expect(madeSvg).not.toHaveBeenCalled();
  });
});

describe("PNG_ORIGIN", () => {
  it("takes every PNG request, and its Vercel headers are dropped", async () => {
    const upstream = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("png", { headers: { "x-vercel-id": "1", server: "Vercel", "Content-Type": "image/png" } }));
    const { deps, site: madeSvg, get } = setup();
    const res = (await get("/api/render?g=blueprint&w=10", { headers: { accept: "image/png" } }, { PNG_ORIGIN: "https://png.test" }))!;
    expect(String(upstream.mock.calls[0]![0])).toBe("https://png.test/api/render?g=blueprint&w=10");
    expect(upstream.mock.calls[0]![1]).toEqual({ method: "GET", headers: { accept: "image/png" } });
    expect(await res.text()).toBe("png");
    expect(res.headers.has("x-vercel-id") || res.headers.has("server")).toBe(false);
    expect(madeSvg).not.toHaveBeenCalled();
  });
});

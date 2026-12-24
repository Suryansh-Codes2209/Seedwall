import { splitRows } from "pigment-render";
import type { PigmentApi } from "pigment-render/internal";
import { planSvg, renderSvgCommandsStrip } from "pigment-render/svg";
import { GENERATOR_HEADER } from "./header";

/**
 * PNGs on Cloudflare Workers, rendered by Pigment (github.com/pigment-render/pigment).
 *
 * Workers Free allows 10 ms of CPU per invocation, so one picture is spread over many: the image API makes the SVG in
 * one, `planPng` reads it and plans horizontal strips in another, `renderStrip` draws each strip in its own, and
 * `routePng` streams them back as one PNG. Whatever Pigment cannot serve gets the 503 notice with a link to the SVG.
 *
 * worker.ts wires this to the runtime; nothing here imports from it, so the tests run in Node.
 */

/**
 * The looks served as PNGs, each with its margin over Pigment's CPU prediction (Turbo): the 95th percentile of its
 * measured over predicted time, times 1.25. From Pigment's bench/seedwall-cost.mjs, 2026-12-24 (pigment-render 0.1.0).
 * A look goes on the list once its PNG matches resvg's and a 1200x630 render fits the budget. Text must be Latin:
 * Devanagari comes back from Pigment as unsupported, and gets the notice.
 */
export const PNG_MARGINS: Readonly<Record<string, number>> = {
  ascent: 1.723,
  blueprint: 1.502,
  circuit: 1.277,
  clockwork: 1.035,
  "code-city": 2.261,
  contributions: 1.141,
  geometric: 1.409,
  "git-graph": 0.849,
  "minimal-type": 0.621,
  "op-art": 1.276,
  "pixel-dither": 1.47,
  topographic: 1.254,
  truchet: 2.134,
};

/** A request may make 32 Worker invocations: itself, the plan, the SVG, these strips, and one to spare. */
export const MAX_STRIPS = 28;

/**
 * Pigment's prediction leaves out compressing the PNG, which takes about 6 ms of Cloudflare CPU per megapixel (the
 * middle is 5; measured 2026-12-24 over the listed looks). So a strip may be predicted at 6 ms (`HEADROOM` of the 10)
 * instead of Pigment's usual 7, and holds no more pixels than the last one can compress.
 */
const HEADROOM = 0.6;
const STRIP_PIXELS = 1e6 / 6;

/**
 * The size of a PNG whose link gives none (no `d`, `w` or `h`): half the API's 3024x1964, which no listed look fits.
 * 12 of the 13 fit here by default. SVGs keep the full size.
 */
const DEFAULT_SIZE = { w: 1512, h: 982 };

const QUALITY = "turbo";
const PNG_ROUTES = /^\/api\/(render|daily|s\/[^/]+|u\/[^/]+)\/?$/;

export function isPngRequest(url: URL): boolean {
  const format = url.searchParams.get("format");
  return PNG_ROUTES.test(url.pathname) && format !== "svg" && format !== "json";
}

const svgUrl = (url: URL): URL => {
  const svg = new URL(url);
  svg.searchParams.set("format", "svg");
  return svg;
};

/** The SVG to draw the PNG at `url` from. */
const sourceUrl = (url: URL): URL => {
  const svg = svgUrl(url);
  if (!["d", "w", "h"].some((k) => svg.searchParams.has(k))) {
    svg.searchParams.set("w", String(DEFAULT_SIZE.w));
    svg.searchParams.set("h", String(DEFAULT_SIZE.h));
  }
  return svg;
};

/** The answer for a PNG we cannot make yet. A 503 tells crawlers the outage is temporary. */
export function pausedNotice(url: URL): Response {
  const svg = svgUrl(url);
  const notice = [
    "PNG export is paused while Seedwall moves to Pigment, its new renderer. PNGs will be back soon.",
    `Until then, here is the same image as SVG: ${svg}`,
    "",
  ].join("\n");
  return new Response(notice, {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "86400", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*", Link: `<${svg}>; rel="alternate"; type="image/svg+xml"` },
  });
}

/** What the runtime provides. */
export interface PngDeps {
  /** Pigment's svg build with the fonts registered, or undefined when it failed to load. */
  api: PigmentApi | undefined;
  /** `planPng`, in its own invocation. */
  plan(request: Request): Promise<Response>;
  /** `renderStrip`, in its own invocation. */
  strip(request: Request): Promise<Response>;
  cache: { match(key: string): Promise<Response | undefined>; put(key: string, response: Response): Promise<void> };
  waitUntil(promise: Promise<unknown>): void;
  /** A pass-through stream that fails unless exactly `length` bytes go through (Workers' FixedLengthStream). */
  fixedLength(length: number): { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> };
}

/** Answers PNG requests, from PNG_ORIGIN when one is set and otherwise with Pigment. Undefined for everything else. */
export async function routePng(request: Request, env: { PNG_ORIGIN?: string }, deps: PngDeps): Promise<Response | undefined> {
  const url = new URL(request.url);
  if ((request.method !== "GET" && request.method !== "HEAD") || !isPngRequest(url)) return undefined;
  if (env.PNG_ORIGIN) {
    const upstream = new URL(url.pathname + url.search, env.PNG_ORIGIN);
    const res = await fetch(upstream, { method: request.method, headers: { accept: request.headers.get("accept") ?? "*/*" } });
    const headers = new Headers(res.headers);
    for (const h of ["x-vercel-id", "x-vercel-cache", "server", "strict-transport-security"]) headers.delete(h);
    return new Response(res.body, { status: res.status, headers });
  }
  try {
    return (await servePng(url, request.method === "HEAD", deps)) ?? pausedNotice(url);
  } catch (e) {
    // Over budget, unsupported, a strip stopped for CPU, a bug: all the same to the visitor.
    console.warn(`png: ${url.pathname}${url.search}: ${e instanceof Error ? e.message : String(e)}`);
    return pausedNotice(url);
  }
}

/** The PNG, or undefined when the look is not on the list. Throws when Pigment cannot make it. */
async function servePng(url: URL, head: boolean, { api, plan, strip, cache, waitUntil, fixedLength }: PngDeps): Promise<Response | undefined> {
  if (!api) return undefined;
  // /api/render names its look, so skip the SVG when it is not listed. The other routes only know once it is made.
  if (/^\/api\/render\/?$/.test(url.pathname) && !Object.hasOwn(PNG_MARGINS, url.searchParams.get("g") ?? "")) return undefined;

  const cached = await cache.match(url.href).catch(() => undefined);
  if (cached) return head ? new Response(null, cached) : cached;

  const planned = await plan(new Request(sourceUrl(url)));
  const rows = planned.headers.get(ROWS_HEADER);
  if (!planned.ok || !rows) {
    await planned.body?.cancel();
    return undefined;
  }
  const headers = new Headers(planned.headers);
  headers.delete(ROWS_HEADER);
  if (head) {
    await planned.body?.cancel();
    return new Response(null, { headers });
  }

  const { length, body, done } = await fanOut(api, url, { rows: JSON.parse(rows), commands: await planned.arrayBuffer() }, strip, fixedLength);
  waitUntil(done);
  headers.set("Content-Length", String(length));
  const png = new Response(body, { headers });
  // A cut-off body fails the put, so a broken PNG is never stored.
  waitUntil(cache.put(url.href, png.clone()).catch(() => {}));
  return png;
}

// ---------- the plan ----------

/** The strips' rows ([[y0, y1], ...]), beside the drawing commands in the body. The other headers are the PNG's. */
const ROWS_HEADER = "x-pigment-rows";

/**
 * The invocation that gets the SVG of `request` from the site, reads it into drawing commands and plans the strips.
 * Answers 404 when the look is not on the list. Throws when Pigment cannot make the PNG.
 */
export async function planPng(api: PigmentApi | undefined, request: Request, site: (request: Request) => Promise<Response>): Promise<Response> {
  if (!api) return new Response("Pigment did not load", { status: 500 });
  const svg = await site(request);
  const generator = svg.headers.get(GENERATOR_HEADER) ?? "";
  if (!svg.ok || !Object.hasOwn(PNG_MARGINS, generator)) {
    await svg.body?.cancel();
    return new Response(null, { status: 404 });
  }
  const plan = planSvg(api, await svg.text(), { quality: QUALITY, maxStrips: MAX_STRIPS, headroom: HEADROOM, margin: PNG_MARGINS[generator] });
  if (plan.unsupported.length) throw new Error(`unsupported: ${plan.unsupported.join("; ")}`);
  const strips = Math.max(plan.strips, Math.ceil((plan.width * plan.height) / STRIP_PIXELS));
  const rows = splitRows(plan.height, strips);
  if (strips > MAX_STRIPS || rows.length < strips) throw new Error(`over budget: ${strips} strips to compress ${plan.width}x${plan.height}`);

  const headers = new Headers(svg.headers);
  for (const h of ["content-length", "content-encoding", "etag", "vary"]) headers.delete(h);
  headers.set("Content-Type", "image/png");
  const disposition = headers.get("Content-Disposition");
  if (disposition) headers.set("Content-Disposition", disposition.replace(/\.svg"$/, '.png"'));
  headers.set(ROWS_HEADER, JSON.stringify(rows));
  return new Response(plan.commands as Uint8Array<ArrayBuffer>, { headers });
}

// ---------- strips ----------

/** A strip's header travels in this response header (hex), and its deflate blocks are the body. */
const STRIP_HEADER = "x-pigment-strip";
const STRIP_HEADER_BYTES = 40;
const hex = (b: Uint8Array) => Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => Uint8Array.from({ length: s.length / 2 }, (_, i) => parseInt(s.slice(2 * i, 2 * i + 2), 16));
/** The length of a strip's blocks, from its header. */
const blocksLength = (header: Uint8Array) => new DataView(header.buffer, header.byteOffset, STRIP_HEADER_BYTES).getUint32(36, true);

/** The child invocation: renders one strip of the commands in the body. */
export async function renderStrip(api: PigmentApi | undefined, request: Request): Promise<Response> {
  if (!api) return new Response("Pigment did not load", { status: 500 });
  const q = new URL(request.url).searchParams;
  const rows: [number, number] = [Number(q.get("y0")), Number(q.get("y1"))];
  const strip = renderSvgCommandsStrip(api, new Uint8Array(await request.arrayBuffer()), { quality: QUALITY, encode: "small", rows });
  const header = strip.subarray(0, STRIP_HEADER_BYTES);
  // Checked here, where the whole strip is at hand: per chunk in the parent it would cost tens of ms.
  if (strip.length < STRIP_HEADER_BYTES || blocksLength(header) !== strip.length - STRIP_HEADER_BYTES) return new Response("The strip's length differs from its header", { status: 500 });
  return new Response(strip.subarray(STRIP_HEADER_BYTES) as Uint8Array<ArrayBuffer>, { headers: { "Content-Type": "application/octet-stream", [STRIP_HEADER]: hex(header) } });
}

/** Renders every strip in its own invocation and joins them. Throws, before any byte is sent, if one fails. */
async function fanOut(api: PigmentApi, url: URL, plan: { rows: [number, number][]; commands: ArrayBuffer }, strip: PngDeps["strip"], fixedLength: PngDeps["fixedLength"]) {
  // The binding ignores the URL. The picture's own is kept so that the logs show whose strip it is.
  const stripUrl = (y0: number, y1: number) => {
    const u = new URL(url);
    u.searchParams.set("y0", String(y0));
    u.searchParams.set("y1", String(y1));
    return u;
  };
  const settled = await Promise.allSettled(
    plan.rows.map(([y0, y1]) => strip(new Request(stripUrl(y0, y1), { method: "POST", body: plan.commands }))),
  );
  const strips = settled.map((s) => {
    if (s.status === "rejected") return { error: String(s.reason) };
    const header = s.value.headers.get(STRIP_HEADER);
    if (!s.value.ok || !header || !s.value.body) return { error: `strip answered ${s.value.status}`, body: s.value.body };
    return { header: unhex(header), body: s.value.body };
  });
  const cancelAll = () => { for (const s of strips) s.body?.cancel().catch(() => {}); };
  const headers: Uint8Array[] = [];
  const bodies: ReadableStream<Uint8Array>[] = [];
  for (const s of strips) {
    if (s.error !== undefined) { cancelAll(); throw new Error(s.error); }
    headers.push(s.header);
    bodies.push(s.body);
  }
  let ends: { head: Uint8Array; tail: Uint8Array };
  try { ends = api.stitchHeads(headers); } catch (e) { cancelAll(); throw e; }

  const length = headers.reduce((n, h) => n + blocksLength(h), ends.head.length + ends.tail.length);
  const { readable, writable } = fixedLength(length);
  const pump = async () => {
    let w = writable.getWriter();
    await w.write(ends.head);
    w.releaseLock();
    for (const b of bodies) await b.pipeTo(writable, { preventClose: true });
    w = writable.getWriter();
    await w.write(ends.tail);
    await w.close();
  };
  const done = pump().catch((e) => {
    // The 200 has gone out: end the body with an error rather than a whole-looking PNG.
    console.warn(`png: stream: ${String(e)}`);
    writable.abort(e).catch(() => {});
    cancelAll();
  });
  return { length, body: readable, done };
}

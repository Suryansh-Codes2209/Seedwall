// Cloudflare entry point. Wraps the OpenNext worker that `opennextjs-cloudflare build` writes.
//
// resvg can't run on Workers, so PNG requests to the image API are rendered by Pigment, in strips, each in its own
// invocation (src/lib/worker/png.ts). Looks Pigment can't serve yet get a 503 with a link to the SVG. When PNG_ORIGIN
// is set, every PNG request goes there instead. SVG and JSON responses, and every page, are served by Next.
import { WorkerEntrypoint } from "cloudflare:workers";
import { loadSvg } from "pigment-render/svg";
// @ts-expect-error: a WebAssembly.Module, by wrangler's module rules
import pigmentModule from "pigment-render/wasm/svg/web/pigment_wasm_bg.wasm";
// @ts-expect-error: generated at build time
import { default as handler } from "./.open-next/worker.js";
import { FONTS } from "./src/lib/worker/fonts";
import { planPng, renderStrip, routePng } from "./src/lib/worker/png";
import { warmUp } from "./src/lib/worker/warmUp";

interface Env { PNG_ORIGIN?: string; [key: string]: unknown }
/**
 * Loopback bindings: each call is an invocation of this same version, with its own CPU time. (WORKER_SELF_REFERENCE
 * would reach the deployed version, also from a preview.)
 */
type Loopback = Record<"default" | "PngPlan" | "PngStrip", { fetch(request: Request): Promise<Response> }>;
const loopback = (ctx: ExecutionContext) => ctx.exports as unknown as Loopback;

// In the global scope, so it counts as startup and not as a request's CPU. A failure only turns PNGs off.
const api = await loadSvg({ module: pigmentModule })
  .then((a) => (warmUp(a, FONTS), a))
  .catch((e: unknown) => void console.error("Pigment did not load", e));

// These two are reached only through ctx.exports, never from outside.

/** Reads a picture's SVG and plans its strips. */
export class PngPlan extends WorkerEntrypoint {
  override fetch(request: Request): Promise<Response> {
    return planPng(api, request, (r) => loopback(this.ctx).default.fetch(r));
  }
}

/** Renders one strip of a PNG. */
export class PngStrip extends WorkerEntrypoint {
  override fetch(request: Request): Promise<Response> {
    return renderStrip(api, request);
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const png = await routePng(request, env, {
      api,
      plan: (r) => loopback(ctx).PngPlan.fetch(r),
      strip: (r) => loopback(ctx).PngStrip.fetch(r),
      cache: (caches as unknown as { default: Cache }).default,
      waitUntil: (p) => ctx.waitUntil(p),
      fixedLength: (n) => new FixedLengthStream(n),
    });
    return png ?? handler.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;

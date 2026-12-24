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
import { renderStrip, routePng } from "./src/lib/worker/png";
import { warmUp } from "./src/lib/worker/warmUp";

interface Env { PNG_ORIGIN?: string; [key: string]: unknown }
type Loopback = { fetch(request: Request): Promise<Response> };

// In the global scope, so it counts as startup and not as a request's CPU. A failure only turns PNGs off.
const api = await loadSvg({ module: pigmentModule })
  .then((a) => (warmUp(a, FONTS), a))
  .catch((e: unknown) => void console.error("Pigment did not load", e));

/** One strip of a PNG. Reached only through ctx.exports, never from outside. */
export class PngStrip extends WorkerEntrypoint {
  override fetch(request: Request): Promise<Response> {
    return renderStrip(api, request);
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Loopback bindings: each call is an invocation of this same version, with its own CPU time. (WORKER_SELF_REFERENCE
    // would reach the deployed version, also from a preview.)
    const { default: site, PngStrip: strip } = ctx.exports as unknown as { default: Loopback; PngStrip: Loopback };
    const png = await routePng(request, env, {
      api,
      site: (r) => site.fetch(r),
      strip: (r) => strip.fetch(r),
      cache: (caches as unknown as { default: Cache }).default,
      waitUntil: (p) => ctx.waitUntil(p),
      fixedLength: (n) => new FixedLengthStream(n),
    });
    return png ?? handler.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;

// Cloudflare entry point. Wraps the OpenNext worker that `opennextjs-cloudflare build` writes.
//
// PNG rasterising (resvg) does not fit the Workers Free CPU budget, so until the Pigment renderer
// replaces it, PNG requests to the image API are forwarded to the Vercel deployment (PNG_ORIGIN).
// SVG and JSON responses, and every page, are served here.
// @ts-expect-error: generated at build time
import { default as handler } from "./.open-next/worker.js";

interface Env { PNG_ORIGIN?: string; [key: string]: unknown }

const PNG_ROUTES = /^\/api\/(render|daily|s\/[^/]+|u\/[^/]+)\/?$/;

export function isPngRequest(url: URL): boolean {
  const format = url.searchParams.get("format");
  return PNG_ROUTES.test(url.pathname) && format !== "svg" && format !== "json";
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (env.PNG_ORIGIN && (request.method === "GET" || request.method === "HEAD") && isPngRequest(url)) {
      const upstream = new URL(url.pathname + url.search, env.PNG_ORIGIN);
      const res = await fetch(upstream, { method: request.method, headers: { accept: request.headers.get("accept") ?? "*/*" } });
      const headers = new Headers(res.headers);
      for (const h of ["x-vercel-id", "x-vercel-cache", "server", "strict-transport-security"]) headers.delete(h);
      return new Response(res.body, { status: res.status, headers });
    }
    return handler.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;

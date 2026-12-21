import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

// / and /gallery revalidate hourly (today's wallpaper, the Drive pack), so pages need a writable cache.
// KV holds it (Workers Free: 1,000 writes and 100,000 reads a day); the regional Cache API layer in front
// keeps most page views from reading KV at all. The memory queue revalidates in the background.
export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(kvIncrementalCache, { mode: "long-lived" }),
  queue: memoryQueue,
  enableCacheInterception: true,
});

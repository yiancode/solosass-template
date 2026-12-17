// Only used for Cloudflare Workers. Not type-checked, because the package is not installed by
// default: pnpm add -D @opennextjs/cloudflare wrangler
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Pages are rendered at build time or per request, so no incremental cache is configured.
// If you add `revalidate`, see https://opennext.js.org/cloudflare/caching
export default defineCloudflareConfig();

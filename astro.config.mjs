import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";

// Server-rendered so search/pagination query params hit the
// MCP registry API live on every request.
export default defineConfig({
  output: "server",
  adapter: vercel(),
});

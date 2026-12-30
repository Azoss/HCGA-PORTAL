import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    cloudflare({
      persistState: { path: process.env.PORTAL_STATE ?? ".wrangler/state" },
      viteEnvironment: { name: "ssr" },
    }),
    tanstackStart(),
    viteReact(),
  ],
  resolve: { tsconfigPaths: true },
});

import { defineConfig } from "vite";

// Builds the static client into dist/. The Hono worker is bundled separately by build.mjs.
export default defineConfig({
  base: "/", // absolute: deep links like /app/institutions/x must load /assets/*
  esbuild: { jsx: "automatic", jsxImportSource: "preact" },
  build: { outDir: "dist", emptyOutDir: true, target: "es2020", cssCodeSplit: false },
});

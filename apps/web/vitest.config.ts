import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    // Playwright specs live in ./e2e and run with `yarn test:e2e`.
    dir: "./src",
    // Server code runs in Node; component tests (*.test.tsx) need a DOM.
    environment: "node",
    environmentMatchGlobs: [["**/*.test.tsx", "jsdom"]],
    globals: true,
    passWithNoTests: true,
    // All files share one SQLite database, which allows a single writer.
    fileParallelism: false,
    globalSetup: ["./src/test/global-setup.ts"],
    setupFiles: ["./src/test/setup.ts"],
  },
  // tsconfig keeps JSX as is for Next.js; tests need it compiled.
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});

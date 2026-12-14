import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    // Playwright specs live in ./e2e and run with `yarn test:e2e`.
    dir: "./src",
    environment: "jsdom",
    globals: true,
    passWithNoTests: true,
    setupFiles: ["./src/test/setup.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});

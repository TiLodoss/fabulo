import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    // Server code runs in Node; component tests (*.test.tsx) need a DOM.
    environment: "node",
    environmentMatchGlobs: [["**/*.test.tsx", "jsdom"]],
    globals: true,
    passWithNoTests: true,
    globalSetup: ["./src/test/global-setup.ts"],
    setupFiles: ["./src/test/setup.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});

import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: {
    jsx: "automatic"
  },
  test: {
    include: ["apps/eval-web/src/**/*.test.tsx"],
    environment: "jsdom",
    setupFiles: ["./apps/eval-web/src/test-setup.ts"],
    testTimeout: 30_000
  }
});

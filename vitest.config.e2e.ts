import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    envFiles: [resolve(process.cwd(), ".env.test")],
    include: ["tests/e2e/**/*.test.ts"],
    testTimeout: 60000,
    hookTimeout: 60000,
    setupFiles: ["tests/setup.ts"],
    sequence: {
      concurrent: false,
    },
  },
});

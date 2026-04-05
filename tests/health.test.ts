import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "http";
import { createHttpApp } from "../src/index.js";
import { initLogger } from "../src/logger.js";
import type { AppConfig } from "../src/config.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildConfig(overrides?: Partial<AppConfig>): AppConfig {
  return {
    FIREFLY_BASE_URL: "http://firefly.test",
    FIREFLY_API_TOKEN: "test-token",
    MCP_AUTH_TOKEN: undefined,
    TRANSPORT: "http",
    PORT: 3001,
    HOST: "0.0.0.0",
    FIREFLY_API_TIMEOUT: 30000,
    MAX_PAGE_FETCH: 10,
    LOG_LEVEL: "error",
    ...overrides,
  };
}

async function startServer(
  config: AppConfig
): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  initLogger(config.LOG_LEVEL);
  const app = createHttpApp(config);
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("health endpoint", () => {
  describe("when MCP_AUTH_TOKEN is configured", () => {
    let baseUrl: string;
    let close: () => Promise<void>;

    beforeAll(async () => {
      const s = await startServer(buildConfig({ MCP_AUTH_TOKEN: "test-secret" }));
      baseUrl = s.baseUrl;
      close = s.close;
    });

    afterAll(async () => {
      await close();
    });

    it("GET /health responds 200 without Authorization header", async () => {
      const res = await fetch(`${baseUrl}/health`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ status: "ok", version: "1.0.0" });
    });

    it("POST /mcp without Authorization responds 401", async () => {
      const res = await fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(401);
    });
  });

  describe("when MCP_AUTH_TOKEN is not configured", () => {
    let baseUrl: string;
    let close: () => Promise<void>;

    beforeAll(async () => {
      const s = await startServer(buildConfig({ MCP_AUTH_TOKEN: undefined }));
      baseUrl = s.baseUrl;
      close = s.close;
    });

    afterAll(async () => {
      await close();
    });

    it("GET /health responds 200 without Authorization header", async () => {
      const res = await fetch(`${baseUrl}/health`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ status: "ok", version: "1.0.0" });
    });
  });
});

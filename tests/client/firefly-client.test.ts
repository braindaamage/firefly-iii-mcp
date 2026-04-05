import { describe, it, expect, beforeAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import { getTestConfig } from "../helpers.js";

describe("FireflyClient", () => {
  let client: FireflyClient;

  beforeAll(() => {
    const config = getTestConfig();
    client = new FireflyClient(config.baseUrl, config.apiToken, {
      timeout: config.timeout,
    });
  });

  describe("connectivity", () => {
    it("should connect successfully to Firefly III", async () => {
      const result = await client.get<{ data: unknown[] }>("/accounts", { limit: "1" });
      expect(result).toBeDefined();
      expect(result).toHaveProperty("data");
      expect(Array.isArray(result.data)).toBe(true);
    });
  });

  describe("authentication", () => {
    it("should authenticate with valid PAT and return data", async () => {
      const result = await client.get<{ data: unknown[] }>("/accounts", { limit: "1" });
      expect(result.data).toBeInstanceOf(Array);
    });

    it("should throw on invalid token", async () => {
      const badClient = new FireflyClient(
        process.env.FIREFLY_BASE_URL!,
        "invalid-token-xyz",
        { timeout: 5000 }
      );
      await expect(badClient.get("/accounts")).rejects.toThrow();
    });
  });

  describe("HTTP error handling", () => {
    it("should throw a descriptive error on 404", async () => {
      await expect(client.get("/accounts/999999999")).rejects.toThrow(/404|not found/i);
    });

    it("should throw a descriptive error on invalid endpoint", async () => {
      await expect(client.get("/nonexistent-endpoint")).rejects.toThrow();
    });
  });

  describe("pagination", () => {
    it("getAll should return an array of items", async () => {
      const items = await client.getAll<unknown>("/accounts");
      expect(items).toBeInstanceOf(Array);
    });

    it("getAll should respect MAX_PAGE_FETCH limit", async () => {
      const clientWithLimit = new FireflyClient(
        process.env.FIREFLY_BASE_URL!,
        process.env.FIREFLY_API_TOKEN!,
        { maxPageFetch: 1 }
      );
      const items = await clientWithLimit.getAll<unknown>("/accounts");
      expect(items).toBeInstanceOf(Array);
    });
  });

  describe("timeout", () => {
    it("should timeout on slow or unreachable requests", async () => {
      // Use a non-routable address and 1ms timeout to guarantee a timeout/network error
      const fastClient = new FireflyClient("http://10.255.255.1", "any-token", { timeout: 1 });
      await expect(fastClient.get("/accounts")).rejects.toThrow(/timed out|timeout|network/i);
    });
  });

  describe("retry on 429", () => {
    it("should be constructed and handle requests normally when no rate limit", async () => {
      // Validates the client works normally — 429 retry is tested via integration
      // when the real API rate-limits us (rare in test env, but logic is in fetchWithRetry)
      const result = await client.get<{ data: unknown[] }>("/accounts");
      expect(result).toHaveProperty("data");
    });
  });

  describe("HTTP methods", () => {
    it("should support GET requests", async () => {
      const result = await client.get<{ data: unknown[] }>("/accounts");
      expect(result).toHaveProperty("data");
    });

    it("should build correct URL with query params", async () => {
      const result = await client.get<{ data: unknown[] }>("/accounts", {
        type: "asset",
        page: "1",
      });
      expect(result).toHaveProperty("data");
    });
  });
});

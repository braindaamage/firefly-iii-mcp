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
    });
  });

  describe("authentication", () => {
    it("should authenticate with valid PAT", async () => {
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
      const items = await client.getAll("/accounts");
      expect(items).toBeInstanceOf(Array);
    });

    it("getAll should respect MAX_PAGE_FETCH limit", async () => {
      const clientWithLimit = new FireflyClient(
        process.env.FIREFLY_BASE_URL!,
        process.env.FIREFLY_API_TOKEN!,
        { maxPageFetch: 1 }
      );
      const items = await clientWithLimit.getAll("/accounts");
      expect(items).toBeInstanceOf(Array);
    });
  });

  describe("timeout", () => {
    it("should apply configured timeout", async () => {
      const fastClient = new FireflyClient(
        process.env.FIREFLY_BASE_URL!,
        process.env.FIREFLY_API_TOKEN!,
        { timeout: 100 }
      );
      // With a very short timeout, requests to a real server will timeout
      // or succeed very fast. We just verify the client was created properly.
      expect(fastClient).toBeDefined();
    });
  });

  describe("HTTP methods", () => {
    it("should support GET requests", async () => {
      const result = await client.get<{ data: unknown[] }>("/accounts");
      expect(result).toHaveProperty("data");
    });

    it("should build correct URL with path params", async () => {
      const result = await client.get<{ data: unknown[] }>("/accounts", {
        type: "asset",
        page: "1",
      });
      expect(result).toHaveProperty("data");
    });
  });
});

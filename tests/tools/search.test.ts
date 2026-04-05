import { describe, it, expect, beforeAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleSearchTransactions,
  handleSearchAccounts,
} from "../../src/tools/search.js";

describe("search tools", () => {
  let client: FireflyClient;

  beforeAll(() => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );
  });

  // ─── search_transactions ───────────────────────────────────────────────────

  describe("search_transactions", () => {
    it("should search transactions with a simple query", async () => {
      const result = await handleSearchTransactions(client, { query: "test" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should search with amount_more operator", async () => {
      const result = await handleSearchTransactions(client, { query: "amount_more:0" });
      expect(result.isError).toBeFalsy();
    });

    it("should search with date_after operator", async () => {
      const result = await handleSearchTransactions(client, {
        query: "date_after:2020-01-01",
      });
      expect(result.isError).toBeFalsy();
    });

    it("should support page param", async () => {
      const result = await handleSearchTransactions(client, { query: "test", page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleSearchTransactions(badClient, { query: "test" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── search_accounts ───────────────────────────────────────────────────────

  describe("search_accounts", () => {
    it("should search accounts with a query", async () => {
      const result = await handleSearchAccounts(client, { query: "test" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should search accounts with type filter", async () => {
      const result = await handleSearchAccounts(client, { query: "test", type: "asset" });
      expect(result.isError).toBeFalsy();
    });

    it("should support page param", async () => {
      const result = await handleSearchAccounts(client, { query: "test", page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleSearchAccounts(badClient, { query: "test" });
      expect(result.isError).toBe(true);
    });
  });
});

import { describe, it, expect, beforeAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleAutocompleteAccounts,
  handleAutocompleteCategories,
  handleAutocompleteTags,
  handleAutocompleteBudgets,
  handleAutocompleteBills,
  handleAutocompleteCurrencies,
  handleAutocompletePiggyBanks,
  handleAutocompleteRules,
  handleAutocompleteDescriptions,
} from "../../src/tools/autocomplete.js";

describe("autocomplete tools", () => {
  let client: FireflyClient;

  beforeAll(() => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );
  });

  describe("autocomplete_accounts", () => {
    it("should return account suggestions", async () => {
      const result = await handleAutocompleteAccounts(client, { query: "" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by query", async () => {
      const result = await handleAutocompleteAccounts(client, { query: "test" });
      expect(result.isError).toBeFalsy();
    });

    it("should support type filter", async () => {
      const result = await handleAutocompleteAccounts(client, { query: "", type: "asset" });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleAutocompleteAccounts(badClient, { query: "test" });
      expect(result.isError).toBe(true);
    });
  });

  describe("autocomplete_categories", () => {
    it("should return category suggestions", async () => {
      const result = await handleAutocompleteCategories(client, { query: "" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by query", async () => {
      const result = await handleAutocompleteCategories(client, { query: "test" });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("autocomplete_tags", () => {
    it("should return tag suggestions", async () => {
      const result = await handleAutocompleteTags(client, { query: "" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by query", async () => {
      const result = await handleAutocompleteTags(client, { query: "test" });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("autocomplete_budgets", () => {
    it("should return budget suggestions", async () => {
      const result = await handleAutocompleteBudgets(client, { query: "" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by query", async () => {
      const result = await handleAutocompleteBudgets(client, { query: "test" });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("autocomplete_bills", () => {
    it("should return bill suggestions", async () => {
      const result = await handleAutocompleteBills(client, { query: "" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by query", async () => {
      const result = await handleAutocompleteBills(client, { query: "test" });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("autocomplete_currencies", () => {
    it("should return currency suggestions", async () => {
      const result = await handleAutocompleteCurrencies(client, { query: "" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by query", async () => {
      const result = await handleAutocompleteCurrencies(client, { query: "EUR" });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("autocomplete_piggy_banks", () => {
    it("should return piggy bank suggestions", async () => {
      const result = await handleAutocompletePiggyBanks(client, { query: "" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by query", async () => {
      const result = await handleAutocompletePiggyBanks(client, { query: "test" });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("autocomplete_rules", () => {
    it("should return rule suggestions", async () => {
      const result = await handleAutocompleteRules(client, { query: "" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by query", async () => {
      const result = await handleAutocompleteRules(client, { query: "test" });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("autocomplete_descriptions", () => {
    it("should return transaction description suggestions", async () => {
      const result = await handleAutocompleteDescriptions(client, { query: "" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by query", async () => {
      const result = await handleAutocompleteDescriptions(client, { query: "test" });
      expect(result.isError).toBeFalsy();
    });
  });
});

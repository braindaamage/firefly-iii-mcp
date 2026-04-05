import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleCategoriesList,
  handleCategoriesGet,
  handleCategoriesCreate,
  handleCategoriesUpdate,
  handleCategoriesDelete,
  handleCategoriesTransactions,
} from "../../src/tools/categories.js";
import { createTestCategory, cleanup } from "../helpers.js";

describe("categories tools", () => {
  let client: FireflyClient;
  const createdCategoryIds: number[] = [];
  const createdAccountIds: number[] = [];
  const createdTransactionIds: number[] = [];

  beforeAll(() => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );
  });

  afterAll(async () => {
    await cleanup(client, {
      transactions: createdTransactionIds,
      categories: createdCategoryIds,
      accounts: createdAccountIds,
    });
  });

  describe("categories_list", () => {
    it("should list categories", async () => {
      const result = await handleCategoriesList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should support page param", async () => {
      const result = await handleCategoriesList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleCategoriesList(badClient, {});
      expect(result.isError).toBe(true);
    });
  });

  describe("categories_get", () => {
    it("should get a category by ID", async () => {
      const cat = await createTestCategory(client);
      createdCategoryIds.push(Number(cat.id));

      const result = await handleCategoriesGet(client, { id: cat.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(cat.id));
    });

    it("should return isError for non-existent category", async () => {
      const result = await handleCategoriesGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/404|not found/i);
    });
  });

  describe("categories_create", () => {
    it("should create a category", async () => {
      const result = await handleCategoriesCreate(client, {
        name: `Test Category ${Date.now()}`,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdCategoryIds.push(Number(match[1]));
    });

    it("should create a category with notes", async () => {
      const result = await handleCategoriesCreate(client, {
        name: `Test Notes Cat ${Date.now()}`,
        notes: "Test notes content",
      });
      expect(result.isError).toBeFalsy();

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdCategoryIds.push(Number(match[1]));
    });

    it("should return isError on empty name", async () => {
      const result = await handleCategoriesCreate(client, { name: "" });
      expect(result.isError).toBe(true);
    });
  });

  describe("categories_update", () => {
    it("should update a category name", async () => {
      const cat = await createTestCategory(client);
      createdCategoryIds.push(Number(cat.id));

      const result = await handleCategoriesUpdate(client, {
        id: cat.id,
        name: `Updated Cat ${Date.now()}`,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent category", async () => {
      const result = await handleCategoriesUpdate(client, { id: "999999999", name: "X" });
      expect(result.isError).toBe(true);
    });
  });

  describe("categories_delete", () => {
    it("should delete a category", async () => {
      const cat = await createTestCategory(client);

      const result = await handleCategoriesDelete(client, { id: cat.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent category", async () => {
      const result = await handleCategoriesDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  describe("categories_transactions", () => {
    it("should list transactions for a category (empty is ok)", async () => {
      const cat = await createTestCategory(client);
      createdCategoryIds.push(Number(cat.id));

      const result = await handleCategoriesTransactions(client, { id: cat.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by date range", async () => {
      const cat = await createTestCategory(client);
      createdCategoryIds.push(Number(cat.id));

      const result = await handleCategoriesTransactions(client, {
        id: cat.id,
        start: "2024-01-01",
        end: "2024-12-31",
      });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError for non-existent category", async () => {
      const result = await handleCategoriesTransactions(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });
});

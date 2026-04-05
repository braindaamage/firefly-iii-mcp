import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleTagsList,
  handleTagsGet,
  handleTagsCreate,
  handleTagsUpdate,
  handleTagsDelete,
  handleTagsTransactions,
} from "../../src/tools/tags.js";
import { cleanup } from "../helpers.js";

describe("tags tools", () => {
  let client: FireflyClient;
  const createdTags: string[] = [];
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
      tags: createdTags,
    });
  });

  describe("tags_list", () => {
    it("should list tags", async () => {
      const result = await handleTagsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support page param", async () => {
      const result = await handleTagsList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleTagsList(badClient, {});
      expect(result.isError).toBe(true);
    });
  });

  describe("tags_create", () => {
    it("should create a tag", async () => {
      const tagName = `test-tag-${Date.now()}`;
      const result = await handleTagsCreate(client, { tag: tagName });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|tag/i);
      createdTags.push(tagName);
    });

    it("should create a tag with description and date", async () => {
      const tagName = `test-tag-desc-${Date.now()}`;
      const result = await handleTagsCreate(client, {
        tag: tagName,
        description: "A test tag with description",
        date: "2024-01-01",
      });
      expect(result.isError).toBeFalsy();
      createdTags.push(tagName);
    });

    it("should return isError on empty tag name", async () => {
      const result = await handleTagsCreate(client, { tag: "" });
      expect(result.isError).toBe(true);
    });
  });

  describe("tags_get", () => {
    it("should get a tag by name", async () => {
      const tagName = `test-get-${Date.now()}`;
      await handleTagsCreate(client, { tag: tagName });
      createdTags.push(tagName);

      const result = await handleTagsGet(client, { tag: tagName });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(tagName));
    });

    it("should return isError for non-existent tag", async () => {
      const result = await handleTagsGet(client, { tag: "nonexistent-tag-xyz-999" });
      expect(result.isError).toBe(true);
    });
  });

  describe("tags_update", () => {
    it("should update a tag description", async () => {
      const tagName = `test-update-${Date.now()}`;
      await handleTagsCreate(client, { tag: tagName });
      createdTags.push(tagName);

      const result = await handleTagsUpdate(client, {
        tag: tagName,
        description: "Updated description",
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|tag/i);
    });

    it("should return isError for non-existent tag", async () => {
      const result = await handleTagsUpdate(client, {
        tag: "nonexistent-tag-xyz-999",
        description: "X",
      });
      expect(result.isError).toBe(true);
    });
  });

  describe("tags_delete", () => {
    it("should delete a tag", async () => {
      const tagName = `test-delete-${Date.now()}`;
      await handleTagsCreate(client, { tag: tagName });
      // Don't add to cleanup — we delete in the test

      const result = await handleTagsDelete(client, { tag: tagName });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent tag", async () => {
      const result = await handleTagsDelete(client, { tag: "nonexistent-tag-xyz-999" });
      expect(result.isError).toBe(true);
    });
  });

  describe("tags_transactions", () => {
    it("should list transactions for a tag (empty is ok)", async () => {
      const tagName = `test-tx-tag-${Date.now()}`;
      await handleTagsCreate(client, { tag: tagName });
      createdTags.push(tagName);

      const result = await handleTagsTransactions(client, { tag: tagName });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by date range", async () => {
      const tagName = `test-tx-date-${Date.now()}`;
      await handleTagsCreate(client, { tag: tagName });
      createdTags.push(tagName);

      const result = await handleTagsTransactions(client, {
        tag: tagName,
        start: "2024-01-01",
        end: "2024-12-31",
      });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError for non-existent tag", async () => {
      const result = await handleTagsTransactions(client, { tag: "nonexistent-tag-xyz-999" });
      expect(result.isError).toBe(true);
    });
  });
});

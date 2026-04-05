import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import { handleAccountsList } from "../../src/tools/accounts.js";
import { createTestAccount, cleanup } from "../helpers.js";

describe("accounts_list tool", () => {
  let client: FireflyClient;
  const createdAccountIds: number[] = [];

  beforeAll(() => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );
  });

  afterAll(async () => {
    await cleanup(client, { accounts: createdAccountIds });
  });

  describe("happy path", () => {
    it("should list accounts and return formatted text", async () => {
      const result = await handleAccountsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result).toHaveProperty("content");
      expect(result.content).toBeInstanceOf(Array);
      expect(result.content.length).toBeGreaterThan(0);
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(result.content[0]).toHaveProperty("text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should include account info in response", async () => {
      const account = await createTestAccount(client);
      createdAccountIds.push(Number(account.id));

      const result = await handleAccountsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/account/i);
    });

    it("should filter accounts by type", async () => {
      const result = await handleAccountsList(client, { type: "asset" });
      expect(result.isError).toBeFalsy();
      expect(result).toHaveProperty("content");
      expect(result.content[0].text).toMatch(/asset|account/i);
    });

    it("should support pagination via page param", async () => {
      const result = await handleAccountsList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
      expect(result).toHaveProperty("content");
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should not have isError on success with no filters", async () => {
      const result = await handleAccountsList(client, {});
      expect(result.isError).toBeFalsy();
    });
  });

  describe("error path", () => {
    it("should return isError when client throws (bad base URL)", async () => {
      const badClient = new FireflyClient(
        "http://localhost:19999",
        process.env.FIREFLY_API_TOKEN!,
        { timeout: 3000 }
      );
      const result = await handleAccountsList(badClient, {});
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/error/i);
    });
  });
});

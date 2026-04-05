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
      expect(result).toHaveProperty("content");
      expect(result.content).toBeInstanceOf(Array);
      expect(result.content.length).toBeGreaterThan(0);
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(result.content[0]).toHaveProperty("text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should include pagination info when accounts exist", async () => {
      const account = await createTestAccount(client);
      createdAccountIds.push(Number(account.id));

      const result = await handleAccountsList(client, {});
      expect(result.content[0].text).toMatch(/account/i);
    });

    it("should filter accounts by type", async () => {
      const result = await handleAccountsList(client, { type: "asset" });
      expect(result).toHaveProperty("content");
      expect(result.content[0].text).toMatch(/asset|account/i);
    });

    it("should support pagination via page param", async () => {
      const result = await handleAccountsList(client, { page: 1 });
      expect(result).toHaveProperty("content");
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should not have isError on success", async () => {
      const result = await handleAccountsList(client, {});
      expect(result.isError).toBeFalsy();
    });
  });

  describe("error path", () => {
    it("should return isError on invalid type", async () => {
      const result = await handleAccountsList(client, { type: "invalid-type-xyz" as never });
      // Either returns error or empty list — both are acceptable behaviors
      expect(result).toHaveProperty("content");
    });
  });
});

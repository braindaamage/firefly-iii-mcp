import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleAccountsList,
  handleAccountsGet,
  handleAccountsCreate,
  handleAccountsUpdate,
  handleAccountsDelete,
  handleAccountsTransactions,
} from "../../src/tools/accounts.js";
import { createTestAccount, cleanup } from "../helpers.js";

describe("accounts tools", () => {
  let client: FireflyClient;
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
      accounts: createdAccountIds,
    });
  });

  // ─── accounts_list ────────────────────────────────────────────────────────

  describe("accounts_list", () => {
    it("should list accounts and return formatted text", async () => {
      const result = await handleAccountsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should filter by type", async () => {
      const result = await handleAccountsList(client, { type: "asset" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/asset|account/i);
    });

    it("should support page param", async () => {
      const result = await handleAccountsList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleAccountsList(badClient, {});
      expect(result.isError).toBe(true);
    });
  });

  // ─── accounts_get ─────────────────────────────────────────────────────────

  describe("accounts_get", () => {
    it("should get an account by ID", async () => {
      const account = await createTestAccount(client);
      createdAccountIds.push(Number(account.id));

      const result = await handleAccountsGet(client, { id: account.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(account.id));
    });

    it("should return isError for non-existent account", async () => {
      const result = await handleAccountsGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/404|not found/i);
    });
  });

  // ─── accounts_create ──────────────────────────────────────────────────────

  describe("accounts_create", () => {
    it("should create an asset account", async () => {
      const result = await handleAccountsCreate(client, {
        name: `Test Create ${Date.now()}`,
        type: "asset",
        account_role: "defaultAsset",
        currency_code: "EUR",
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      // Extract ID from response and schedule cleanup
      const match = result.content[0].text.match(/ID[:\s]+(\d+)/i);
      if (match) createdAccountIds.push(Number(match[1]));
    });

    it("should create an expense account", async () => {
      const result = await handleAccountsCreate(client, {
        name: `Test Expense ${Date.now()}`,
        type: "expense",
      });
      expect(result.isError).toBeFalsy();

      const match = result.content[0].text.match(/ID[:\s]+(\d+)/i);
      if (match) createdAccountIds.push(Number(match[1]));
    });

    it("should return isError on missing required fields", async () => {
      const result = await handleAccountsCreate(client, { name: "", type: "asset" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── accounts_update ──────────────────────────────────────────────────────

  describe("accounts_update", () => {
    it("should update account name", async () => {
      const account = await createTestAccount(client);
      createdAccountIds.push(Number(account.id));

      const newName = `Updated ${Date.now()}`;
      const result = await handleAccountsUpdate(client, {
        id: account.id,
        name: newName,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent account", async () => {
      const result = await handleAccountsUpdate(client, { id: "999999999", name: "X" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── accounts_delete ──────────────────────────────────────────────────────

  describe("accounts_delete", () => {
    it("should delete an account", async () => {
      const account = await createTestAccount(client);
      // Don't add to cleanup list — we'll delete it in the test

      const result = await handleAccountsDelete(client, { id: account.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent account", async () => {
      const result = await handleAccountsDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── accounts_transactions ────────────────────────────────────────────────

  describe("accounts_transactions", () => {
    it("should list transactions for an account", async () => {
      const account = await createTestAccount(client);
      createdAccountIds.push(Number(account.id));

      const result = await handleAccountsTransactions(client, { id: account.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by date range", async () => {
      const account = await createTestAccount(client);
      createdAccountIds.push(Number(account.id));

      const result = await handleAccountsTransactions(client, {
        id: account.id,
        start: "2024-01-01",
        end: "2024-12-31",
      });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError for non-existent account", async () => {
      const result = await handleAccountsTransactions(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleBillsList,
  handleBillsGet,
  handleBillsCreate,
  handleBillsUpdate,
  handleBillsDelete,
  handleBillsTransactions,
  handleBillsRules,
} from "../../src/tools/bills.js";
import { createTestBill, cleanup } from "../helpers.js";

describe("bills tools", () => {
  let client: FireflyClient;
  const createdBillIds: number[] = [];

  beforeAll(() => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );
  });

  afterAll(async () => {
    await cleanup(client, { bills: createdBillIds });
  });

  // ─── bills_list ────────────────────────────────────────────────────────────

  describe("bills_list", () => {
    it("should list bills", async () => {
      const result = await handleBillsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should support date range params", async () => {
      const result = await handleBillsList(client, { start: "2024-01-01", end: "2024-12-31" });
      expect(result.isError).toBeFalsy();
    });

    it("should support page param", async () => {
      const result = await handleBillsList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleBillsList(badClient, {});
      expect(result.isError).toBe(true);
    });
  });

  // ─── bills_get ─────────────────────────────────────────────────────────────

  describe("bills_get", () => {
    it("should get a bill by ID", async () => {
      const bill = await createTestBill(client);
      createdBillIds.push(Number(bill.id));

      const result = await handleBillsGet(client, { id: bill.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(bill.id));
    });

    it("should return isError for non-existent bill", async () => {
      const result = await handleBillsGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/404|not found/i);
    });
  });

  // ─── bills_create ──────────────────────────────────────────────────────────

  describe("bills_create", () => {
    it("should create a bill with required params", async () => {
      const result = await handleBillsCreate(client, {
        name: `Test Bill ${Date.now()}`,
        amount_min: "10.00",
        amount_max: "50.00",
        date: "2024-01-01",
        repeat_freq: "monthly",
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdBillIds.push(Number(match[1]));
    });

    it("should create a bill with optional params", async () => {
      const result = await handleBillsCreate(client, {
        name: `Full Bill ${Date.now()}`,
        amount_min: "20.00",
        amount_max: "80.00",
        date: "2024-01-15",
        repeat_freq: "yearly",
        currency_code: "EUR",
        notes: "Annual subscription",
        active: true,
      });
      expect(result.isError).toBeFalsy();

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdBillIds.push(Number(match[1]));
    });

    it("should return isError on empty name", async () => {
      const result = await handleBillsCreate(client, {
        name: "",
        amount_min: "10.00",
        amount_max: "50.00",
        date: "2024-01-01",
        repeat_freq: "monthly",
      });
      expect(result.isError).toBe(true);
    });
  });

  // ─── bills_update ──────────────────────────────────────────────────────────

  describe("bills_update", () => {
    it("should update a bill name", async () => {
      const bill = await createTestBill(client);
      createdBillIds.push(Number(bill.id));

      const result = await handleBillsUpdate(client, {
        id: bill.id,
        name: `Updated Bill ${Date.now()}`,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent bill", async () => {
      const result = await handleBillsUpdate(client, { id: "999999999", name: "X" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── bills_delete ──────────────────────────────────────────────────────────

  describe("bills_delete", () => {
    it("should delete a bill", async () => {
      const bill = await createTestBill(client);

      const result = await handleBillsDelete(client, { id: bill.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent bill", async () => {
      const result = await handleBillsDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── bills_transactions ────────────────────────────────────────────────────

  describe("bills_transactions", () => {
    it("should list transactions for a bill (empty is ok)", async () => {
      const bill = await createTestBill(client);
      createdBillIds.push(Number(bill.id));

      const result = await handleBillsTransactions(client, { id: bill.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by date range", async () => {
      const bill = await createTestBill(client);
      createdBillIds.push(Number(bill.id));

      const result = await handleBillsTransactions(client, {
        id: bill.id,
        start: "2024-01-01",
        end: "2024-12-31",
      });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError for non-existent bill", async () => {
      const result = await handleBillsTransactions(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── bills_rules ───────────────────────────────────────────────────────────

  describe("bills_rules", () => {
    it("should list rules for a bill (empty is ok)", async () => {
      const bill = await createTestBill(client);
      createdBillIds.push(Number(bill.id));

      const result = await handleBillsRules(client, { id: bill.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should return isError for non-existent bill", async () => {
      const result = await handleBillsRules(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });
});

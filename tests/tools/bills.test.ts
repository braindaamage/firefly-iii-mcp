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
import { BillsCreateSchema, BillsUpdateSchema } from "../../src/tools/bills.js";
import { createTestBill, cleanup } from "../helpers.js";

describe("bills tools", () => {
  let client: FireflyClient;
  const createdBillIds: number[] = [];

  beforeAll(() => {
    client = new FireflyClient(process.env.FIREFLY_BASE_URL!, process.env.FIREFLY_API_TOKEN!);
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

  // ─── date range (pay_dates / paid_dates / next_expected_match) ─────────────

  describe("date range", () => {
    const start = "2030-01-01";
    const end = "2030-03-31";
    let billId = "";
    let billName = "";

    beforeAll(async () => {
      billName = `Range bill ${Date.now()}`;
      const res = await handleBillsCreate(client, {
        name: billName,
        amount_min: "5.00",
        amount_max: "5.00",
        date: "2030-01-10",
        repeat_freq: "monthly",
      });
      expect(res.isError).toBeFalsy();
      billId = res.content[0].text.match(/\*\*ID:\*\* (\d+)/)![1];
      createdBillIds.push(Number(billId));
    });

    it("bills_get with start/end shows expected pay dates and next match", async () => {
      const result = await handleBillsGet(client, { id: billId, start, end });
      expect(result.isError).toBeFalsy();
      const text = result.content[0].text;
      expect(text).toMatch(/\*\*Pay dates:\*\* .*2030-01-10/);
      expect(text).toMatch(/\*\*Next expected match:\*\* 2030-01-10/);
    });

    it("bills_get without range omits pay dates", async () => {
      const result = await handleBillsGet(client, { id: billId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).not.toMatch(/Pay dates/);
    });

    it("bills_list with start/end shows per-bill expected dates", async () => {
      const result = await handleBillsList(client, { start, end });
      expect(result.isError).toBeFalsy();
      const text = result.content[0].text;
      const idx = text.indexOf(billName);
      expect(idx).toBeGreaterThan(-1);
      const after = text.slice(idx, idx + 400);
      expect(after).toMatch(/Expected in range: .*2030-01-10/);
      expect(text).not.toMatch(/Pass start and end/);
    });

    it("bills_list without range adds a hint", async () => {
      const result = await handleBillsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/Pass start and end/);
    });

    it("formatter shows paid dates with amount and transaction id", async () => {
      const fake = {
        get: async () => ({
          data: {
            id: "1",
            attributes: {
              name: "Fake",
              repeat_freq: "monthly",
              active: true,
              paid_dates: [
                {
                  date: "2030-01-10T00:00:00+01:00",
                  amount: "5.00",
                  currency_symbol: "€",
                  transaction_group_id: "42",
                },
              ],
            },
          },
        }),
      } as unknown as FireflyClient;
      const result = await handleBillsGet(fake, { id: "1", start, end });
      expect(result.content[0].text).toMatch(/\*\*Paid dates:\*\* 2030-01-10 €5.00 \[tx 42\]/);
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

  // ─── full subscription fields ──────────────────────────────────────────────

  describe("bills full fields", () => {
    const idFrom = (text: string): string => {
      const m = text.match(/\*\*ID:\*\*\s*(\d+)/);
      expect(m).not.toBeNull();
      createdBillIds.push(Number(m![1]));
      return m![1];
    };
    const base = () => ({
      name: `Sub ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      amount_min: "9.99",
      amount_max: "12.99",
      date: "2030-01-01",
      repeat_freq: "monthly" as const,
      currency_code: "EUR",
    });

    it("should create a bill with all new fields and return them", async () => {
      const group = `Group ${Date.now()}`;
      const result = await handleBillsCreate(client, {
        ...base(),
        skip: 2,
        end_date: "2035-01-01",
        extension_date: "2031-01-01",
        object_group_title: group,
      });
      expect(result.isError).toBeFalsy();
      const text = result.content[0].text;
      expect(text).toMatch(/\*\*Start date:\*\* 2030-01-01/);
      expect(text).toMatch(/\*\*Skip:\*\* 2/);
      expect(text).toMatch(/\*\*End date:\*\* 2035-01-01/);
      expect(text).toMatch(/\*\*Extension date:\*\* 2031-01-01/);
      expect(text).toContain(`**Group:** ${group}`);
      const id = idFrom(text);

      const got = await handleBillsGet(client, { id });
      expect(got.content[0].text).toContain(`**Group:** ${group}`);
      expect(got.content[0].text).toMatch(/\*\*Skip:\*\* 2/);
    });

    it("should create the bill active when active is not passed", async () => {
      const result = await handleBillsCreate(client, base());
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/\*\*Active:\*\* true/);
      idFrom(result.content[0].text);
    });

    it("should respect active: false", async () => {
      const result = await handleBillsCreate(client, { ...base(), active: false });
      expect(result.content[0].text).toMatch(/\*\*Active:\*\* false/);
      idFrom(result.content[0].text);
    });

    it("should update skip, extension_date and group, then remove the group with empty string", async () => {
      const created = await handleBillsCreate(client, base());
      const id = idFrom(created.content[0].text);
      const group = `UpdGroup ${Date.now()}`;

      const upd = await handleBillsUpdate(client, {
        id,
        skip: 1,
        extension_date: "2032-06-01",
        object_group_title: group,
      });
      expect(upd.isError).toBeFalsy();
      expect(upd.content[0].text).toMatch(/\*\*Skip:\*\* 1/);
      const ord = await handleBillsUpdate(client, { id, order: 5 });
      expect(ord.content[0].text).toMatch(/\*\*Order:\*\* 5/);
      expect(upd.content[0].text).toMatch(/\*\*Extension date:\*\* 2032-06-01/);
      expect(upd.content[0].text).toContain(`**Group:** ${group}`);
      expect(upd.content[0].text).toMatch(/\*\*Active:\*\* true/);

      const cleared = await handleBillsUpdate(client, { id, object_group_title: "" });
      expect(cleared.isError).toBeFalsy();
      expect(cleared.content[0].text).not.toContain("**Group:**");
    });

    it("formatter should show new fields from a bill payload and omit order when 0", async () => {
      const fake = {
        get: async () => ({
          data: {
            id: "7",
            attributes: {
              name: "Netflix",
              amount_min: "9.00",
              amount_max: "12.00",
              repeat_freq: "monthly",
              active: true,
              date: "2024-01-01",
              skip: 1,
              end_date: "2030-01-01",
              extension_date: "2029-01-01",
              order: 0,
              object_group_id: "3",
              object_group_title: "Streaming",
              next_expected_match: "2026-12-01",
              next_expected_match_diff: "in 3 days",
              pay_dates: ["a1", "a2", "a3", "a4", "a5", "a6", "a7"],
              paid_dates: [{ date: "2026-11-01" }],
            },
          },
        }),
      } as unknown as FireflyClient;
      const text = (await handleBillsGet(fake, { id: "7" })).content[0].text;
      expect(text).toContain("**Start date:** 2024-01-01");
      expect(text).not.toContain("**Next Date:**");
      expect(text).not.toContain("**Order:**");
      expect(text).toContain("**Group:** Streaming (ID: 3)");
      expect(text).toContain("**Next expected match:** 2026-12-01 (in 3 days)");
      expect(text).toContain("(+2 more)");
      expect(text).toContain("**Paid dates:** 2026-11-01");
    });

    it("schemas should validate skip range and date format", () => {
      const ok = { ...base() };
      expect(BillsCreateSchema.safeParse({ ...ok, skip: 32 }).success).toBe(false);
      expect(BillsCreateSchema.safeParse({ ...ok, skip: -1 }).success).toBe(false);
      expect(BillsCreateSchema.safeParse({ ...ok, end_date: "01/01/2035" }).success).toBe(false);
      expect(BillsUpdateSchema.safeParse({ id: "1", extension_date: "2031-01-01" }).success).toBe(
        true
      );
      expect(BillsCreateSchema.parse(ok).active).toBe(true);
    });
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleRecurrencesList,
  handleRecurrencesGet,
  handleRecurrencesCreate,
  handleRecurrencesUpdate,
  handleRecurrencesDelete,
  handleRecurrencesTrigger,
} from "../../src/tools/recurrences.js";
import { createTestAccount, createTestRecurrence, cleanup } from "../helpers.js";

describe("recurrences tools", () => {
  let client: FireflyClient;
  let sourceAccountId: string;
  let destinationAccountId: string;
  const createdRecurrenceIds: number[] = [];
  const createdAccountIds: number[] = [];

  beforeAll(async () => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );

    // v6 requires source_id/destination_id — create dedicated test accounts
    const src = await createTestAccount(client, {
      name: `Rec Source ${Date.now()}`,
      type: "asset",
      account_role: "defaultAsset",
    });
    sourceAccountId = src.id;
    createdAccountIds.push(Number(src.id));

    const dest = await createTestAccount(client, {
      name: `Rec Dest ${Date.now()}`,
      type: "expense",
    });
    destinationAccountId = dest.id;
    createdAccountIds.push(Number(dest.id));
  });

  afterAll(async () => {
    await cleanup(client, { recurrences: createdRecurrenceIds, accounts: createdAccountIds });
  });

  // ─── recurrences_list ──────────────────────────────────────────────────────

  describe("recurrences_list", () => {
    it("should list recurrences", async () => {
      const result = await handleRecurrencesList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should support page param", async () => {
      const result = await handleRecurrencesList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleRecurrencesList(badClient, {});
      expect(result.isError).toBe(true);
    });
  });

  // ─── recurrences_get ───────────────────────────────────────────────────────

  describe("recurrences_get", () => {
    it("should get a recurrence by ID", async () => {
      const rec = await createTestRecurrence(client, undefined, sourceAccountId, destinationAccountId);
      createdRecurrenceIds.push(Number(rec.id));

      const result = await handleRecurrencesGet(client, { id: rec.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(rec.id));
    });

    it("should return isError for non-existent recurrence", async () => {
      const result = await handleRecurrencesGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/404|not found/i);
    });
  });

  // ─── recurrences_create ────────────────────────────────────────────────────

  describe("recurrences_create", () => {
    it("should create a recurrence with required params", async () => {
      const result = await handleRecurrencesCreate(client, {
        type: "withdrawal",
        title: `Test Recurrence ${Date.now()}`,
        first_date: new Date().toISOString().split("T")[0],
        nr_of_repetitions: 3,
        repetitions: [{ type: "monthly", moment: "1" }],
        transactions: [
          {
            description: "Monthly expense",
            amount: "50.00",
            source_id: sourceAccountId,
            destination_id: destinationAccountId,
          },
        ],
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdRecurrenceIds.push(Number(match[1]));
    });

    it("should create a recurrence with optional params", async () => {
      const result = await handleRecurrencesCreate(client, {
        type: "withdrawal",
        title: `Full Recurrence ${Date.now()}`,
        description: "Monthly rent payment",
        first_date: new Date().toISOString().split("T")[0],
        repeat_until: "2025-12-31",
        active: true,
        apply_rules: false,
        repetitions: [{ type: "monthly", moment: "1", skip: 0, weekend: 1 }],
        transactions: [
          {
            description: "Rent",
            amount: "800.00",
            source_id: sourceAccountId,
            destination_id: destinationAccountId,
            currency_code: "EUR",
          },
        ],
      });
      expect(result.isError).toBeFalsy();

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdRecurrenceIds.push(Number(match[1]));
    });

    it("should return isError on empty title", async () => {
      const result = await handleRecurrencesCreate(client, {
        type: "withdrawal",
        title: "",
        first_date: new Date().toISOString().split("T")[0],
        repetitions: [{ type: "monthly", moment: "1" }],
        transactions: [{ description: "X", amount: "1.00" }],
      });
      expect(result.isError).toBe(true);
    });
  });

  // ─── recurrences_update ────────────────────────────────────────────────────

  describe("recurrences_update", () => {
    it("should update a recurrence title", async () => {
      const rec = await createTestRecurrence(client, undefined, sourceAccountId, destinationAccountId);
      createdRecurrenceIds.push(Number(rec.id));

      // v6 requires repetitions and transactions even on update
      const result = await handleRecurrencesUpdate(client, {
        id: rec.id,
        title: `Updated Recurrence ${Date.now()}`,
        repetitions: [{ type: "monthly", moment: "1" }],
        transactions: [{
          description: "Updated txn",
          amount: "10.00",
          source_id: sourceAccountId,
          destination_id: destinationAccountId,
        }],
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent recurrence", async () => {
      const result = await handleRecurrencesUpdate(client, { id: "999999999", title: "X" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── recurrences_delete ────────────────────────────────────────────────────

  describe("recurrences_delete", () => {
    it("should delete a recurrence", async () => {
      const rec = await createTestRecurrence(client, undefined, sourceAccountId, destinationAccountId);

      const result = await handleRecurrencesDelete(client, { id: rec.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent recurrence", async () => {
      const result = await handleRecurrencesDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── recurrences_trigger ───────────────────────────────────────────────────

  describe("recurrences_trigger", () => {
    it("should trigger recurrences", async () => {
      const result = await handleRecurrencesTrigger(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support date param", async () => {
      const result = await handleRecurrencesTrigger(client, {
        date: new Date().toISOString().split("T")[0],
      });
      expect(result.isError).toBeFalsy();
    });
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleBudgetsList,
  handleBudgetsGet,
  handleBudgetsCreate,
  handleBudgetsUpdate,
  handleBudgetsDelete,
  handleBudgetsTransactions,
  handleBudgetLimitsList,
  handleBudgetLimitsCreate,
  handleBudgetLimitsUpdate,
  handleBudgetLimitsDelete,
} from "../../src/tools/budgets.js";
import { createTestBudget, cleanup } from "../helpers.js";

describe("budgets tools", () => {
  let client: FireflyClient;
  const createdBudgetIds: number[] = [];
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
      budgets: createdBudgetIds,
    });
  });

  // ─── budgets_list ──────────────────────────────────────────────────────────

  describe("budgets_list", () => {
    it("should list budgets", async () => {
      const result = await handleBudgetsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should support page param", async () => {
      const result = await handleBudgetsList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should support date range params", async () => {
      const result = await handleBudgetsList(client, { start: "2024-01-01", end: "2024-12-31" });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleBudgetsList(badClient, {});
      expect(result.isError).toBe(true);
    });
  });

  // ─── budgets_get ───────────────────────────────────────────────────────────

  describe("budgets_get", () => {
    it("should get a budget by ID", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const result = await handleBudgetsGet(client, { id: budget.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(budget.id));
    });

    it("should return isError for non-existent budget", async () => {
      const result = await handleBudgetsGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/404|not found/i);
    });
  });

  // ─── budgets_create ────────────────────────────────────────────────────────

  describe("budgets_create", () => {
    it("should create a budget with a name", async () => {
      const result = await handleBudgetsCreate(client, {
        name: `Test Budget ${Date.now()}`,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdBudgetIds.push(Number(match[1]));
    });

    it("should create a budget with optional params", async () => {
      const result = await handleBudgetsCreate(client, {
        name: `Auto Budget ${Date.now()}`,
        active: true,
        auto_budget_type: "reset",
        auto_budget_amount: "500.00",
        auto_budget_period: "monthly",
        auto_budget_currency_code: "EUR",
      });
      expect(result.isError).toBeFalsy();

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdBudgetIds.push(Number(match[1]));
    });

    it("should return isError on empty name", async () => {
      const result = await handleBudgetsCreate(client, { name: "" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── budgets_update ────────────────────────────────────────────────────────

  describe("budgets_update", () => {
    it("should update a budget name", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const result = await handleBudgetsUpdate(client, {
        id: budget.id,
        name: `Updated Budget ${Date.now()}`,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent budget", async () => {
      const result = await handleBudgetsUpdate(client, { id: "999999999", name: "X" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── budgets_delete ────────────────────────────────────────────────────────

  describe("budgets_delete", () => {
    it("should delete a budget", async () => {
      const budget = await createTestBudget(client);

      const result = await handleBudgetsDelete(client, { id: budget.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent budget", async () => {
      const result = await handleBudgetsDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── budgets_transactions ──────────────────────────────────────────────────

  describe("budgets_transactions", () => {
    it("should list transactions for a budget (empty is ok)", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const result = await handleBudgetsTransactions(client, { id: budget.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should filter by date range", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const result = await handleBudgetsTransactions(client, {
        id: budget.id,
        start: "2024-01-01",
        end: "2024-12-31",
      });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError for non-existent budget", async () => {
      const result = await handleBudgetsTransactions(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── budget_limits ─────────────────────────────────────────────────────────

  describe("budget_limits_list", () => {
    it("should list limits for a budget (empty is ok)", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const result = await handleBudgetLimitsList(client, { budget_id: budget.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support date range filter", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const result = await handleBudgetLimitsList(client, {
        budget_id: budget.id,
        start: "2024-01-01",
        end: "2024-12-31",
      });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError for non-existent budget", async () => {
      const result = await handleBudgetLimitsList(client, { budget_id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  describe("budget_limits_create", () => {
    it("should create a budget limit", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const result = await handleBudgetLimitsCreate(client, {
        budget_id: budget.id,
        start: "2024-01-01",
        end: "2024-01-31",
        amount: "200.00",
        currency_code: "EUR",
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);
    });

    it("should return isError for non-existent budget", async () => {
      const result = await handleBudgetLimitsCreate(client, {
        budget_id: "999999999",
        start: "2024-01-01",
        end: "2024-01-31",
        amount: "100.00",
      });
      expect(result.isError).toBe(true);
    });
  });

  describe("budget_limits_update", () => {
    it("should update a budget limit", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const createResult = await handleBudgetLimitsCreate(client, {
        budget_id: budget.id,
        start: "2024-02-01",
        end: "2024-02-29",
        amount: "100.00",
      });
      expect(createResult.isError).toBeFalsy();
      const limitMatch = createResult.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      const limitId = limitMatch?.[1] ?? "";

      const result = await handleBudgetLimitsUpdate(client, {
        budget_id: budget.id,
        limit_id: limitId,
        amount: "150.00",
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent limit", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const result = await handleBudgetLimitsUpdate(client, {
        budget_id: budget.id,
        limit_id: "999999999",
        amount: "100.00",
      });
      expect(result.isError).toBe(true);
    });
  });

  describe("budget_limits_delete", () => {
    it("should delete a budget limit", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const createResult = await handleBudgetLimitsCreate(client, {
        budget_id: budget.id,
        start: "2024-03-01",
        end: "2024-03-31",
        amount: "100.00",
      });
      expect(createResult.isError).toBeFalsy();
      const limitMatch = createResult.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      const limitId = limitMatch?.[1] ?? "";

      const result = await handleBudgetLimitsDelete(client, {
        budget_id: budget.id,
        limit_id: limitId,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent limit", async () => {
      const budget = await createTestBudget(client);
      createdBudgetIds.push(Number(budget.id));

      const result = await handleBudgetLimitsDelete(client, {
        budget_id: budget.id,
        limit_id: "999999999",
      });
      expect(result.isError).toBe(true);
    });
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleReportsSummary,
  handleReportsExpenseByCategory,
  handleReportsExpenseByBudget,
  handleReportsExpenseByAccount,
  handleReportsExpenseByTag,
  handleReportsExpenseByBill,
  handleReportsExpenseTotal,
  handleReportsIncomeByCategory,
  handleReportsIncomeByAccount,
  handleReportsIncomeByTag,
  handleReportsIncomeTotal,
  handleReportsTransferTotal,
  handleChartsAccountOverview,
  handleChartsBudgetOverview,
  handleChartsCategoryOverview,
} from "../../src/tools/reports.js";
import {
  createTestAccount,
  createTestTransaction,
  createTestCategory,
  createTestBudget,
  cleanup,
} from "../helpers.js";

describe("reports tools", () => {
  let client: FireflyClient;
  let assetAccountId: string;
  const createdAccountIds: number[] = [];
  const createdTransactionIds: number[] = [];
  const createdBudgetIds: number[] = [];
  const createdCategoryIds: number[] = [];

  const start = "2024-01-01";
  const end = "2024-12-31";

  beforeAll(async () => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );

    // Create test data for reports
    const account = await createTestAccount(client, { name: `Reports Test Account ${Date.now()}` });
    assetAccountId = account.id;
    createdAccountIds.push(Number(account.id));

    const category = await createTestCategory(client, `Reports Category ${Date.now()}`);
    createdCategoryIds.push(Number(category.id));

    const budget = await createTestBudget(client, `Reports Budget ${Date.now()}`);
    createdBudgetIds.push(Number(budget.id));

    const tx = await createTestTransaction(client, {
      type: "withdrawal",
      date: "2024-06-15",
      amount: "50.00",
      description: "Reports test transaction",
      source_id: account.id,
      destination_name: "Test Expense",
      category_name: category.attributes.name as string,
      budget_id: budget.id,
      tags: ["reports-test-tag"],
    });
    createdTransactionIds.push(Number(tx.id));
  });

  afterAll(async () => {
    await cleanup(client, {
      transactions: createdTransactionIds,
      categories: createdCategoryIds,
      budgets: createdBudgetIds,
      accounts: createdAccountIds,
    });
  });

  // ─── reports_summary ───────────────────────────────────────────────────────

  describe("reports_summary", () => {
    it("should return summary for a date range", async () => {
      const result = await handleReportsSummary(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should support currency_code param", async () => {
      const result = await handleReportsSummary(client, { start, end, currency_code: "EUR" });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleReportsSummary(badClient, { start, end });
      expect(result.isError).toBe(true);
    });
  });

  // ─── insight tools ─────────────────────────────────────────────────────────

  describe("reports_expense_by_category", () => {
    it("should return expense by category", async () => {
      const result = await handleReportsExpenseByCategory(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support accounts filter", async () => {
      const result = await handleReportsExpenseByCategory(client, {
        start,
        end,
        accounts: [assetAccountId],
      });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("reports_expense_by_budget", () => {
    it("should return expense by budget", async () => {
      const result = await handleReportsExpenseByBudget(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("reports_expense_by_account", () => {
    it("should return expense by account", async () => {
      const result = await handleReportsExpenseByAccount(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("reports_expense_by_tag", () => {
    it("should return expense by tag", async () => {
      const result = await handleReportsExpenseByTag(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("reports_expense_by_bill", () => {
    it("should return expense by bill", async () => {
      const result = await handleReportsExpenseByBill(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("reports_expense_total", () => {
    it("should return total expense", async () => {
      const result = await handleReportsExpenseTotal(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("reports_income_by_category", () => {
    it("should return income by category", async () => {
      const result = await handleReportsIncomeByCategory(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("reports_income_by_account", () => {
    it("should return income by account", async () => {
      const result = await handleReportsIncomeByAccount(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("reports_income_by_tag", () => {
    it("should return income by tag", async () => {
      const result = await handleReportsIncomeByTag(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("reports_income_total", () => {
    it("should return total income", async () => {
      const result = await handleReportsIncomeTotal(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("reports_transfer_total", () => {
    it("should return total transfers", async () => {
      const result = await handleReportsTransferTotal(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  // ─── chart tools ───────────────────────────────────────────────────────────

  describe("charts_account_overview", () => {
    it("should return account overview chart data", async () => {
      const result = await handleChartsAccountOverview(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("charts_budget_overview", () => {
    it("should return budget overview chart data", async () => {
      const result = await handleChartsBudgetOverview(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("charts_category_overview", () => {
    it("should return category overview chart data", async () => {
      const result = await handleChartsCategoryOverview(client, { start, end });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });
});

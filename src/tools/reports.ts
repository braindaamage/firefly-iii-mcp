import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { errorResult } from "./formatters.js";

// ─── Shared schemas ───────────────────────────────────────────────────────────

const InsightParamsSchema = z.object({
  start: z.string().describe("Start date (YYYY-MM-DD)"),
  end: z.string().describe("End date (YYYY-MM-DD)"),
  accounts: z
    .array(z.string())
    .optional()
    .describe("Optional list of asset account IDs to filter by"),
});

const ChartParamsSchema = z.object({
  start: z.string().describe("Start date (YYYY-MM-DD)"),
  end: z.string().describe("End date (YYYY-MM-DD)"),
});

// ─── Exported schemas ─────────────────────────────────────────────────────────

export const ReportsSummarySchema = z.object({
  start: z.string().describe("Start date (YYYY-MM-DD)"),
  end: z.string().describe("End date (YYYY-MM-DD)"),
  currency_code: z
    .string()
    .optional()
    .describe("Currency code to filter summary values (e.g. EUR)"),
});

export const ReportsExpenseByCategorySchema = InsightParamsSchema;
export const ReportsExpenseByBudgetSchema = InsightParamsSchema;
export const ReportsExpenseByAccountSchema = InsightParamsSchema;
export const ReportsExpenseByTagSchema = InsightParamsSchema;
export const ReportsExpenseByBillSchema = InsightParamsSchema;
export const ReportsExpenseTotalSchema = InsightParamsSchema;
export const ReportsIncomeByCategorySchema = InsightParamsSchema;
export const ReportsIncomeByAccountSchema = InsightParamsSchema;
export const ReportsIncomeByTagSchema = InsightParamsSchema;
export const ReportsIncomeTotalSchema = InsightParamsSchema;
export const ReportsTransferTotalSchema = InsightParamsSchema;

export const ChartsAccountOverviewSchema = ChartParamsSchema;
export const ChartsBudgetOverviewSchema = ChartParamsSchema;
export const ChartsCategoryOverviewSchema = ChartParamsSchema;

export type ReportsSummaryParams = z.infer<typeof ReportsSummarySchema>;
export type InsightParams = z.infer<typeof InsightParamsSchema>;
export type ChartParams = z.infer<typeof ChartParamsSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface SummaryEntry {
  key: string;
  title: string;
  monetary_value?: number;
  currency_code?: string;
  value_parsed?: string;
}

type SummaryResponse = Record<string, SummaryEntry>;

interface InsightItem {
  name?: string;
  id?: string;
  difference?: string;
  difference_float?: number;
  currency_code?: string;
  currency_id?: string;
}

interface ChartSeries {
  label?: string;
  currency_code?: string;
  entries?: Record<string, string | number>;
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatSummary(data: SummaryResponse): string {
  const entries = Object.values(data);
  if (entries.length === 0) return "No summary data available.";

  const lines = ["**Financial Summary:**", ""];
  entries.forEach((entry) => {
    const value = entry.value_parsed ?? `${entry.currency_code ?? ""} ${entry.monetary_value ?? 0}`;
    lines.push(`**${entry.title}:** ${value}`);
  });
  return lines.join("\n");
}

function formatInsightItems(items: InsightItem[], label: string): string {
  if (items.length === 0) return `No ${label} data found for the given period.`;

  const lines = [`**${label}:**`, ""];
  items.forEach((item, i) => {
    const name = item.name ?? item.id ?? "(no name)";
    const amount = `${item.currency_code ?? ""} ${item.difference ?? "0"}`.trim();
    lines.push(`${i + 1}. ${name} — ${amount}`);
  });
  return lines.join("\n");
}

function formatChartData(series: ChartSeries[]): string {
  if (series.length === 0) return "No chart data found for the given period.";

  const lines: string[] = [];
  series.forEach((s) => {
    const label = s.label ?? "(unnamed)";
    const currency = s.currency_code ? ` (${s.currency_code})` : "";
    lines.push(`**${label}**${currency}:`);
    if (s.entries && Object.keys(s.entries).length > 0) {
      Object.entries(s.entries).forEach(([date, amount]) => {
        lines.push(`  ${date}: ${amount}`);
      });
    } else {
      lines.push("  (no entries)");
    }
    lines.push("");
  });
  return lines.join("\n").trim();
}

// ─── Shared insight helper ────────────────────────────────────────────────────

async function fetchInsight(
  client: FireflyClient,
  endpoint: string,
  params: InsightParams,
  label: string
): Promise<CallToolResult> {
  const q: Record<string, string | string[]> = {
    start: params.start,
    end: params.end,
  };
  if (params.accounts?.length) q["accounts[]"] = params.accounts;

  const items = await client.get<InsightItem[]>(endpoint, q);
  return { content: [{ type: "text", text: formatInsightItems(items, label) }] };
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleReportsSummary(
  client: FireflyClient,
  params: ReportsSummaryParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = { start: params.start, end: params.end };
    if (params.currency_code) q.currency_code = params.currency_code;

    const data = await client.get<SummaryResponse>("/summary/basic", q);
    return { content: [{ type: "text", text: formatSummary(data) }] };
  } catch (error) {
    return errorResult("fetching summary report", error);
  }
}

export async function handleReportsExpenseByCategory(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/expense/category", params, "Expense by Category");
  } catch (error) {
    return errorResult("fetching expense by category", error);
  }
}

export async function handleReportsExpenseByBudget(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/expense/budget", params, "Expense by Budget");
  } catch (error) {
    return errorResult("fetching expense by budget", error);
  }
}

export async function handleReportsExpenseByAccount(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/expense/expense", params, "Expense by Account");
  } catch (error) {
    return errorResult("fetching expense by account", error);
  }
}

export async function handleReportsExpenseByTag(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/expense/tag", params, "Expense by Tag");
  } catch (error) {
    return errorResult("fetching expense by tag", error);
  }
}

export async function handleReportsExpenseByBill(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/expense/bill", params, "Expense by Bill");
  } catch (error) {
    return errorResult("fetching expense by bill", error);
  }
}

export async function handleReportsExpenseTotal(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/expense/total", params, "Total Expense");
  } catch (error) {
    return errorResult("fetching expense total", error);
  }
}

export async function handleReportsIncomeByCategory(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/income/category", params, "Income by Category");
  } catch (error) {
    return errorResult("fetching income by category", error);
  }
}

export async function handleReportsIncomeByAccount(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/income/revenue", params, "Income by Account");
  } catch (error) {
    return errorResult("fetching income by account", error);
  }
}

export async function handleReportsIncomeByTag(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/income/tag", params, "Income by Tag");
  } catch (error) {
    return errorResult("fetching income by tag", error);
  }
}

export async function handleReportsIncomeTotal(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/income/total", params, "Total Income");
  } catch (error) {
    return errorResult("fetching income total", error);
  }
}

export async function handleReportsTransferTotal(
  client: FireflyClient,
  params: InsightParams
): Promise<CallToolResult> {
  try {
    return await fetchInsight(client, "/insight/transfer/total", params, "Total Transfers");
  } catch (error) {
    return errorResult("fetching transfer total", error);
  }
}

export async function handleChartsAccountOverview(
  client: FireflyClient,
  params: ChartParams
): Promise<CallToolResult> {
  try {
    const q = { start: params.start, end: params.end };
    const data = await client.get<ChartSeries[]>("/chart/account/overview", q);
    return { content: [{ type: "text", text: formatChartData(data) }] };
  } catch (error) {
    return errorResult("fetching account overview chart", error);
  }
}

export async function handleChartsBudgetOverview(
  client: FireflyClient,
  params: ChartParams
): Promise<CallToolResult> {
  try {
    const q = { start: params.start, end: params.end };
    const data = await client.get<ChartSeries[]>("/chart/budget/overview", q);
    return { content: [{ type: "text", text: formatChartData(data) }] };
  } catch (error) {
    return errorResult("fetching budget overview chart", error);
  }
}

export async function handleChartsCategoryOverview(
  client: FireflyClient,
  params: ChartParams
): Promise<CallToolResult> {
  try {
    const q = { start: params.start, end: params.end };
    const data = await client.get<ChartSeries[]>("/chart/category/overview", q);
    return { content: [{ type: "text", text: formatChartData(data) }] };
  } catch (error) {
    return errorResult("fetching category overview chart", error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

const readOnlyAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const reportsSummaryAnnotations = { title: "Reports: Financial Summary", ...readOnlyAnnotations };
export const reportsExpenseByCategoryAnnotations = { title: "Reports: Expense by Category", ...readOnlyAnnotations };
export const reportsExpenseByBudgetAnnotations = { title: "Reports: Expense by Budget", ...readOnlyAnnotations };
export const reportsExpenseByAccountAnnotations = { title: "Reports: Expense by Account", ...readOnlyAnnotations };
export const reportsExpenseByTagAnnotations = { title: "Reports: Expense by Tag", ...readOnlyAnnotations };
export const reportsExpenseByBillAnnotations = { title: "Reports: Expense by Bill", ...readOnlyAnnotations };
export const reportsExpenseTotalAnnotations = { title: "Reports: Total Expense", ...readOnlyAnnotations };
export const reportsIncomeByCategoryAnnotations = { title: "Reports: Income by Category", ...readOnlyAnnotations };
export const reportsIncomeByAccountAnnotations = { title: "Reports: Income by Account", ...readOnlyAnnotations };
export const reportsIncomeByTagAnnotations = { title: "Reports: Income by Tag", ...readOnlyAnnotations };
export const reportsIncomeTotalAnnotations = { title: "Reports: Total Income", ...readOnlyAnnotations };
export const reportsTransferTotalAnnotations = { title: "Reports: Total Transfers", ...readOnlyAnnotations };
export const chartsAccountOverviewAnnotations = { title: "Charts: Account Overview", ...readOnlyAnnotations };
export const chartsBudgetOverviewAnnotations = { title: "Charts: Budget Overview", ...readOnlyAnnotations };
export const chartsCategoryOverviewAnnotations = { title: "Charts: Category Overview", ...readOnlyAnnotations };

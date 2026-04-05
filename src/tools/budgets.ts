import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { formatTransactionSummary, paginationFooter, errorResult } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const BudgetsListSchema = z.object({
  start: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date (YYYY-MM-DD)"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export const BudgetsGetSchema = z.object({
  id: z.string().min(1).describe("Budget ID"),
});

export const BudgetsCreateSchema = z.object({
  name: z.string().min(1).describe("Budget name"),
  active: z.boolean().optional().describe("Whether the budget is active"),
  auto_budget_type: z
    .enum(["reset", "rollover", "none"])
    .optional()
    .describe("Auto-budget type: reset (monthly), rollover (carry over), or none"),
  auto_budget_amount: z.string().optional().describe("Auto-budget amount"),
  auto_budget_period: z
    .enum(["daily", "weekly", "monthly", "quarterly", "half-year", "yearly"])
    .optional()
    .describe("Auto-budget period"),
  auto_budget_currency_code: z.string().optional().describe("Currency code for auto-budget"),
});

export const BudgetsUpdateSchema = z.object({
  id: z.string().min(1).describe("Budget ID"),
  name: z.string().min(1).optional().describe("Budget name"),
  active: z.boolean().optional().describe("Whether the budget is active"),
  auto_budget_type: z
    .enum(["reset", "rollover", "none"])
    .optional()
    .describe("Auto-budget type"),
  auto_budget_amount: z.string().optional().describe("Auto-budget amount"),
  auto_budget_period: z
    .enum(["daily", "weekly", "monthly", "quarterly", "half-year", "yearly"])
    .optional()
    .describe("Auto-budget period"),
  auto_budget_currency_code: z.string().optional().describe("Currency code for auto-budget"),
});

export const BudgetsDeleteSchema = z.object({
  id: z.string().min(1).describe("Budget ID"),
});

export const BudgetsTransactionsSchema = z.object({
  id: z.string().min(1).describe("Budget ID"),
  start: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date (YYYY-MM-DD)"),
  type: z
    .enum(["withdrawal", "deposit", "transfer", "reconciliation"])
    .optional()
    .describe("Filter by transaction type"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export const BudgetLimitsListSchema = z.object({
  budget_id: z.string().min(1).describe("Budget ID"),
  start: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date (YYYY-MM-DD)"),
});

export const BudgetLimitsCreateSchema = z.object({
  budget_id: z.string().min(1).describe("Budget ID"),
  start: z.string().describe("Limit start date (YYYY-MM-DD)"),
  end: z.string().describe("Limit end date (YYYY-MM-DD)"),
  amount: z.string().describe("Budget limit amount"),
  currency_code: z.string().optional().describe("Currency code (defaults to default currency)"),
});

export const BudgetLimitsUpdateSchema = z.object({
  budget_id: z.string().min(1).describe("Budget ID"),
  limit_id: z.string().min(1).describe("Budget limit ID"),
  amount: z.string().optional().describe("Budget limit amount"),
  start: z.string().optional().describe("Limit start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("Limit end date (YYYY-MM-DD)"),
  currency_code: z.string().optional().describe("Currency code"),
});

export const BudgetLimitsDeleteSchema = z.object({
  budget_id: z.string().min(1).describe("Budget ID"),
  limit_id: z.string().min(1).describe("Budget limit ID"),
});

export type BudgetsListParams = z.infer<typeof BudgetsListSchema>;
export type BudgetsGetParams = z.infer<typeof BudgetsGetSchema>;
export type BudgetsCreateParams = z.infer<typeof BudgetsCreateSchema>;
export type BudgetsUpdateParams = z.infer<typeof BudgetsUpdateSchema>;
export type BudgetsDeleteParams = z.infer<typeof BudgetsDeleteSchema>;
export type BudgetsTransactionsParams = z.infer<typeof BudgetsTransactionsSchema>;
export type BudgetLimitsListParams = z.infer<typeof BudgetLimitsListSchema>;
export type BudgetLimitsCreateParams = z.infer<typeof BudgetLimitsCreateSchema>;
export type BudgetLimitsUpdateParams = z.infer<typeof BudgetLimitsUpdateSchema>;
export type BudgetLimitsDeleteParams = z.infer<typeof BudgetLimitsDeleteSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface BudgetAttributes {
  name: string;
  active?: boolean;
  auto_budget_type?: string | null;
  auto_budget_amount?: string | null;
  auto_budget_period?: string | null;
  auto_budget_currency_code?: string | null;
}

interface BudgetData {
  id: string;
  attributes: BudgetAttributes;
}

interface BudgetsListResponse {
  data: BudgetData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface BudgetResponse {
  data: BudgetData;
}

interface BudgetLimitAttributes {
  start: string;
  end: string;
  amount: string;
  currency_code?: string;
  spent?: string;
}

interface BudgetLimitData {
  id: string;
  attributes: BudgetLimitAttributes;
}

interface BudgetLimitsListResponse {
  data: BudgetLimitData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface BudgetLimitResponse {
  data: BudgetLimitData;
}

interface TransactionGroupAttributes {
  transactions?: Array<{
    date?: string;
    description?: string;
    amount?: string;
    currency_code?: string;
    currency_symbol?: string;
  }>;
}

interface TransactionData {
  id: string;
  attributes: TransactionGroupAttributes;
}

interface TransactionsListResponse {
  data: TransactionData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatBudget(budget: BudgetData): string {
  const a = budget.attributes;
  const lines = [
    `**ID:** ${budget.id}`,
    `**Name:** ${a.name}`,
    `**Active:** ${a.active ?? false}`,
  ];
  if (a.auto_budget_type && a.auto_budget_type !== "none") {
    lines.push(`**Auto Budget:** ${a.auto_budget_type} ${a.auto_budget_amount ?? "—"} ${a.auto_budget_currency_code ?? ""} per ${a.auto_budget_period ?? "—"}`);
  }
  return lines.join("\n");
}

function formatBudgetLimit(limit: BudgetLimitData): string {
  const a = limit.attributes;
  const lines = [
    `**ID:** ${limit.id}`,
    `**Period:** ${a.start} to ${a.end}`,
    `**Amount:** ${a.currency_code ?? ""} ${a.amount}`,
  ];
  if (a.spent) lines.push(`**Spent:** ${a.spent}`);
  return lines.join("\n");
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleBudgetsList(
  client: FireflyClient,
  params: BudgetsListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.start) q.start = params.start;
    if (params.end) q.end = params.end;
    if (params.page) q.page = String(params.page);

    const response = await client.get<BudgetsListResponse>("/budgets", q);
    const budgets = response.data;
    const pagination = response.meta?.pagination;

    if (budgets.length === 0) {
      return { content: [{ type: "text", text: "No budgets found." }] };
    }

    const header = pagination
      ? `Found ${pagination.total} budget(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${budgets.length} budget(s):`;

    const lines = [header, ""];
    budgets.forEach((b, i) =>
      lines.push(`${i + 1}. [ID: ${b.id}] ${b.attributes.name} (active: ${b.attributes.active ?? false})`)
    );
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing budgets", error);
  }
}

export async function handleBudgetsGet(
  client: FireflyClient,
  params: BudgetsGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<BudgetResponse>(`/budgets/${params.id}`);
    return { content: [{ type: "text", text: formatBudget(response.data) }] };
  } catch (error) {
    return errorResult(`getting budget ${params.id}`, error);
  }
}

export async function handleBudgetsCreate(
  client: FireflyClient,
  params: BudgetsCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<BudgetResponse>("/budgets", params);
    return {
      content: [
        { type: "text", text: `Budget created successfully.\n\n${formatBudget(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult("creating budget", error);
  }
}

export async function handleBudgetsUpdate(
  client: FireflyClient,
  params: BudgetsUpdateParams
): Promise<CallToolResult> {
  try {
    const { id, ...body } = params;
    const response = await client.put<BudgetResponse>(`/budgets/${id}`, body);
    return {
      content: [
        { type: "text", text: `Budget updated successfully.\n\n${formatBudget(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult(`updating budget ${params.id}`, error);
  }
}

export async function handleBudgetsDelete(
  client: FireflyClient,
  params: BudgetsDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/budgets/${params.id}`);
    return { content: [{ type: "text", text: `Budget ${params.id} deleted successfully.` }] };
  } catch (error) {
    return errorResult(`deleting budget ${params.id}`, error);
  }
}

export async function handleBudgetsTransactions(
  client: FireflyClient,
  params: BudgetsTransactionsParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.start) q.start = params.start;
    if (params.end) q.end = params.end;
    if (params.type) q.type = params.type;
    if (params.page) q.page = String(params.page);

    const response = await client.get<TransactionsListResponse>(
      `/budgets/${params.id}/transactions`,
      q
    );
    const transactions = response.data;
    const pagination = response.meta?.pagination;

    if (transactions.length === 0) {
      return {
        content: [{ type: "text", text: `No transactions found for budget ${params.id}.` }],
      };
    }

    const header = pagination
      ? `Found ${pagination.total} transaction(s) for budget ${params.id} (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${transactions.length} transaction(s) for budget ${params.id}:`;

    const lines = [header, ""];
    transactions.forEach((tx, i) => lines.push(formatTransactionSummary(tx, i + 1)));
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`listing transactions for budget ${params.id}`, error);
  }
}

export async function handleBudgetLimitsList(
  client: FireflyClient,
  params: BudgetLimitsListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.start) q.start = params.start;
    if (params.end) q.end = params.end;

    const response = await client.get<BudgetLimitsListResponse>(
      `/budgets/${params.budget_id}/limits`,
      q
    );
    const limits = response.data;
    const pagination = response.meta?.pagination;

    if (limits.length === 0) {
      return {
        content: [{ type: "text", text: `No budget limits found for budget ${params.budget_id}.` }],
      };
    }

    const header = pagination
      ? `Found ${pagination.total} limit(s) for budget ${params.budget_id} (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${limits.length} limit(s) for budget ${params.budget_id}:`;

    const lines = [header, ""];
    limits.forEach((l, i) =>
      lines.push(`${i + 1}. [ID: ${l.id}] ${l.attributes.start} → ${l.attributes.end}: ${l.attributes.currency_code ?? ""} ${l.attributes.amount}`)
    );
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`listing limits for budget ${params.budget_id}`, error);
  }
}

export async function handleBudgetLimitsCreate(
  client: FireflyClient,
  params: BudgetLimitsCreateParams
): Promise<CallToolResult> {
  try {
    const { budget_id, ...body } = params;
    const response = await client.post<BudgetLimitResponse>(`/budgets/${budget_id}/limits`, body);
    return {
      content: [
        {
          type: "text",
          text: `Budget limit created successfully.\n\n${formatBudgetLimit(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`creating limit for budget ${params.budget_id}`, error);
  }
}

export async function handleBudgetLimitsUpdate(
  client: FireflyClient,
  params: BudgetLimitsUpdateParams
): Promise<CallToolResult> {
  try {
    const { budget_id, limit_id, ...body } = params;
    const response = await client.put<BudgetLimitResponse>(
      `/budgets/${budget_id}/limits/${limit_id}`,
      body
    );
    return {
      content: [
        {
          type: "text",
          text: `Budget limit updated successfully.\n\n${formatBudgetLimit(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`updating limit ${params.limit_id} for budget ${params.budget_id}`, error);
  }
}

export async function handleBudgetLimitsDelete(
  client: FireflyClient,
  params: BudgetLimitsDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/budgets/${params.budget_id}/limits/${params.limit_id}`);
    return {
      content: [
        {
          type: "text",
          text: `Budget limit ${params.limit_id} deleted successfully.`,
        },
      ],
    };
  } catch (error) {
    return errorResult(
      `deleting limit ${params.limit_id} for budget ${params.budget_id}`,
      error
    );
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const budgetsListAnnotations = {
  title: "List Budgets",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const budgetsGetAnnotations = {
  title: "Get Budget",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const budgetsCreateAnnotations = {
  title: "Create Budget",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const budgetsUpdateAnnotations = {
  title: "Update Budget",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const budgetsDeleteAnnotations = {
  title: "Delete Budget",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};
export const budgetsTransactionsAnnotations = {
  title: "List Budget Transactions",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const budgetLimitsListAnnotations = {
  title: "List Budget Limits",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const budgetLimitsCreateAnnotations = {
  title: "Create Budget Limit",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const budgetLimitsUpdateAnnotations = {
  title: "Update Budget Limit",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const budgetLimitsDeleteAnnotations = {
  title: "Delete Budget Limit",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};

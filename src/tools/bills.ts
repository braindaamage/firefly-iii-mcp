import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { formatTransactionSummary, paginationFooter, errorResult } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const BillsListSchema = z.object({
  start: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date (YYYY-MM-DD)"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export const BillsGetSchema = z.object({
  id: z.string().min(1).describe("Bill ID"),
});

export const BillsCreateSchema = z.object({
  name: z.string().min(1).describe("Bill name"),
  amount_min: z.string().describe("Minimum expected amount"),
  amount_max: z.string().describe("Maximum expected amount"),
  date: z.string().describe("Bill date (YYYY-MM-DD)"),
  repeat_freq: z
    .enum(["weekly", "monthly", "quarterly", "half-year", "yearly"])
    .describe("Recurrence frequency"),
  currency_code: z.string().optional().describe("Currency code (defaults to default currency)"),
  notes: z.string().optional().describe("Notes"),
  active: z.boolean().optional().describe("Whether the bill is active"),
});

export const BillsUpdateSchema = z.object({
  id: z.string().min(1).describe("Bill ID"),
  name: z.string().min(1).optional().describe("Bill name"),
  amount_min: z.string().optional().describe("Minimum expected amount"),
  amount_max: z.string().optional().describe("Maximum expected amount"),
  date: z.string().optional().describe("Bill date (YYYY-MM-DD)"),
  repeat_freq: z
    .enum(["weekly", "monthly", "quarterly", "half-year", "yearly"])
    .optional()
    .describe("Recurrence frequency"),
  currency_code: z.string().optional().describe("Currency code"),
  notes: z.string().optional().describe("Notes"),
  active: z.boolean().optional().describe("Whether the bill is active"),
});

export const BillsDeleteSchema = z.object({
  id: z.string().min(1).describe("Bill ID"),
});

export const BillsTransactionsSchema = z.object({
  id: z.string().min(1).describe("Bill ID"),
  start: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date (YYYY-MM-DD)"),
  type: z
    .enum(["withdrawal", "deposit", "transfer", "reconciliation"])
    .optional()
    .describe("Filter by transaction type"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export const BillsRulesSchema = z.object({
  id: z.string().min(1).describe("Bill ID"),
});

export type BillsListParams = z.infer<typeof BillsListSchema>;
export type BillsGetParams = z.infer<typeof BillsGetSchema>;
export type BillsCreateParams = z.infer<typeof BillsCreateSchema>;
export type BillsUpdateParams = z.infer<typeof BillsUpdateSchema>;
export type BillsDeleteParams = z.infer<typeof BillsDeleteSchema>;
export type BillsTransactionsParams = z.infer<typeof BillsTransactionsSchema>;
export type BillsRulesParams = z.infer<typeof BillsRulesSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface BillAttributes {
  name: string;
  amount_min?: string;
  amount_max?: string;
  date?: string;
  repeat_freq?: string;
  currency_code?: string;
  currency_symbol?: string;
  active?: boolean;
  notes?: string | null;
  pay_dates?: string[];
  paid_dates?: Array<{ date: string; transaction_journal_id: string }>;
}

interface BillData {
  id: string;
  attributes: BillAttributes;
}

interface BillsListResponse {
  data: BillData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface BillResponse {
  data: BillData;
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

interface RuleAttributes {
  title: string;
  active?: boolean;
  trigger?: string;
}

interface RuleData {
  id: string;
  attributes: RuleAttributes;
}

interface RulesListResponse {
  data: RuleData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatBill(bill: BillData): string {
  const a = bill.attributes;
  const currency = a.currency_symbol ?? a.currency_code ?? "";
  const lines = [
    `**ID:** ${bill.id}`,
    `**Name:** ${a.name}`,
    `**Amount:** ${currency} ${a.amount_min ?? "—"} – ${a.amount_max ?? "—"}`,
    `**Frequency:** ${a.repeat_freq ?? "—"}`,
    `**Active:** ${a.active ?? false}`,
  ];
  if (a.date) lines.push(`**Next Date:** ${a.date}`);
  if (a.notes) lines.push(`**Notes:** ${a.notes}`);
  return lines.join("\n");
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleBillsList(
  client: FireflyClient,
  params: BillsListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.start) q.start = params.start;
    if (params.end) q.end = params.end;
    if (params.page) q.page = String(params.page);

    const response = await client.get<BillsListResponse>("/bills", q);
    const bills = response.data;
    const pagination = response.meta?.pagination;

    if (bills.length === 0) {
      return { content: [{ type: "text", text: "No bills found." }] };
    }

    const header = pagination
      ? `Found ${pagination.total} bill(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${bills.length} bill(s):`;

    const lines = [header, ""];
    bills.forEach((b, i) => {
      const a = b.attributes;
      const currency = a.currency_symbol ?? a.currency_code ?? "";
      lines.push(
        `${i + 1}. [ID: ${b.id}] ${a.name} — ${currency} ${a.amount_min ?? "—"}–${a.amount_max ?? "—"} (${a.repeat_freq ?? "—"})`
      );
    });
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing bills", error);
  }
}

export async function handleBillsGet(
  client: FireflyClient,
  params: BillsGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<BillResponse>(`/bills/${params.id}`);
    return { content: [{ type: "text", text: formatBill(response.data) }] };
  } catch (error) {
    return errorResult(`getting bill ${params.id}`, error);
  }
}

export async function handleBillsCreate(
  client: FireflyClient,
  params: BillsCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<BillResponse>("/bills", params);
    return {
      content: [
        { type: "text", text: `Bill created successfully.\n\n${formatBill(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult("creating bill", error);
  }
}

export async function handleBillsUpdate(
  client: FireflyClient,
  params: BillsUpdateParams
): Promise<CallToolResult> {
  try {
    const { id, ...body } = params;
    const response = await client.put<BillResponse>(`/bills/${id}`, body);
    return {
      content: [
        { type: "text", text: `Bill updated successfully.\n\n${formatBill(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult(`updating bill ${params.id}`, error);
  }
}

export async function handleBillsDelete(
  client: FireflyClient,
  params: BillsDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/bills/${params.id}`);
    return { content: [{ type: "text", text: `Bill ${params.id} deleted successfully.` }] };
  } catch (error) {
    return errorResult(`deleting bill ${params.id}`, error);
  }
}

export async function handleBillsTransactions(
  client: FireflyClient,
  params: BillsTransactionsParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.start) q.start = params.start;
    if (params.end) q.end = params.end;
    if (params.type) q.type = params.type;
    if (params.page) q.page = String(params.page);

    const response = await client.get<TransactionsListResponse>(
      `/bills/${params.id}/transactions`,
      q
    );
    const transactions = response.data;
    const pagination = response.meta?.pagination;

    if (transactions.length === 0) {
      return {
        content: [{ type: "text", text: `No transactions found for bill ${params.id}.` }],
      };
    }

    const header = pagination
      ? `Found ${pagination.total} transaction(s) for bill ${params.id} (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${transactions.length} transaction(s) for bill ${params.id}:`;

    const lines = [header, ""];
    transactions.forEach((tx, i) => lines.push(formatTransactionSummary(tx, i + 1)));
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`listing transactions for bill ${params.id}`, error);
  }
}

export async function handleBillsRules(
  client: FireflyClient,
  params: BillsRulesParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<RulesListResponse>(`/bills/${params.id}/rules`);
    const rules = response.data;

    if (rules.length === 0) {
      return {
        content: [{ type: "text", text: `No rules found for bill ${params.id}.` }],
      };
    }

    const lines = [`Found ${rules.length} rule(s) for bill ${params.id}:`, ""];
    rules.forEach((r, i) =>
      lines.push(`${i + 1}. [ID: ${r.id}] ${r.attributes.title} (active: ${r.attributes.active ?? false})`)
    );

    return { content: [{ type: "text", text: lines.join("\n") }] };
  } catch (error) {
    return errorResult(`listing rules for bill ${params.id}`, error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const billsListAnnotations = {
  title: "List Bills",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const billsGetAnnotations = {
  title: "Get Bill",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const billsCreateAnnotations = {
  title: "Create Bill",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const billsUpdateAnnotations = {
  title: "Update Bill",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const billsDeleteAnnotations = {
  title: "Delete Bill",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};
export const billsTransactionsAnnotations = {
  title: "List Bill Transactions",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const billsRulesAnnotations = {
  title: "List Bill Rules",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

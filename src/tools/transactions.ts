import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";

// ─── Split schema (reused in create and update) ───────────────────────────────

const TransactionSplitCreateSchema = z.object({
  type: z
    .enum(["withdrawal", "deposit", "transfer", "reconciliation"])
    .describe("Transaction type"),
  date: z.string().describe("Transaction date (YYYY-MM-DD)"),
  amount: z.string().describe("Transaction amount"),
  description: z.string().describe("Transaction description"),
  order: z.number().int().optional().describe("Order within a split"),
  currency_code: z.string().optional().describe("Currency code (e.g. EUR, USD)"),
  foreign_amount: z.string().optional().describe("Amount in foreign currency"),
  foreign_currency_code: z.string().optional().describe("Foreign currency code"),
  source_id: z.string().optional().describe("Source account ID"),
  source_name: z.string().optional().describe("Source account name"),
  destination_id: z.string().optional().describe("Destination account ID"),
  destination_name: z.string().optional().describe("Destination account name"),
  budget_id: z.string().optional().describe("Budget ID"),
  budget_name: z.string().optional().describe("Budget name"),
  category_id: z.string().optional().describe("Category ID"),
  category_name: z.string().optional().describe("Category name"),
  bill_id: z.string().optional().describe("Bill ID"),
  bill_name: z.string().optional().describe("Bill name"),
  tags: z.array(z.string()).optional().describe("Tags"),
  notes: z.string().optional().describe("Notes"),
  piggy_bank_id: z.string().optional().describe("Piggy bank ID (for transfers)"),
  reconciled: z.boolean().optional().describe("Whether the transaction is reconciled"),
  external_id: z.string().optional().describe("External ID"),
  internal_reference: z.string().optional().describe("Internal reference"),
});

const TransactionSplitUpdateSchema = z.object({
  transaction_journal_id: z
    .string()
    .optional()
    .describe("Journal ID of the split to update (omit to create new split)"),
  type: z.enum(["withdrawal", "deposit", "transfer", "reconciliation"]).optional(),
  date: z.string().optional().describe("Transaction date (YYYY-MM-DD)"),
  amount: z.string().optional().describe("Transaction amount"),
  description: z.string().optional().describe("Transaction description"),
  order: z.number().int().optional(),
  currency_code: z.string().optional(),
  foreign_amount: z.string().optional(),
  foreign_currency_code: z.string().optional(),
  source_id: z.string().optional(),
  source_name: z.string().optional(),
  destination_id: z.string().optional(),
  destination_name: z.string().optional(),
  budget_id: z.string().optional(),
  budget_name: z.string().optional(),
  category_id: z.string().optional(),
  category_name: z.string().optional(),
  bill_id: z.string().optional(),
  bill_name: z.string().optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().optional(),
  reconciled: z.boolean().optional(),
});

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const TransactionsListSchema = z.object({
  start: z.string().optional().describe("Start date filter (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date filter (YYYY-MM-DD)"),
  type: z
    .enum(["withdrawal", "deposit", "transfer", "reconciliation"])
    .optional()
    .describe("Filter by transaction type"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export const TransactionsGetSchema = z.object({
  id: z.string().min(1).describe("Transaction group ID"),
});

export const TransactionsCreateSchema = z.object({
  transactions: z
    .array(TransactionSplitCreateSchema)
    .min(1)
    .describe(
      "Array of transaction splits. Single item = simple transaction. Multiple items = split transaction."
    ),
  error_if_duplicate_hash: z
    .boolean()
    .optional()
    .describe("Return error if duplicate transaction detected"),
  apply_rules: z.boolean().optional().describe("Apply Firefly III rules to this transaction"),
  fire_webhooks: z.boolean().optional().describe("Fire webhooks for this transaction"),
  group_title: z
    .string()
    .optional()
    .describe("Title for split transaction groups (required when multiple splits)"),
});

export const TransactionsUpdateSchema = z.object({
  id: z.string().min(1).describe("Transaction group ID"),
  transactions: z
    .array(TransactionSplitUpdateSchema)
    .min(1)
    .describe(
      "Array of splits to update. Include transaction_journal_id to update existing split; omit to create new split."
    ),
  apply_rules: z.boolean().optional(),
  fire_webhooks: z.boolean().optional(),
  group_title: z.string().optional(),
});

export const TransactionsDeleteSchema = z.object({
  id: z.string().min(1).describe("Transaction group ID to delete (deletes all splits)"),
});

export const TransactionJournalsGetSchema = z.object({
  journal_id: z.string().min(1).describe("Transaction journal (split) ID"),
});

export const TransactionJournalsDeleteSchema = z.object({
  journal_id: z.string().min(1).describe("Transaction journal (split) ID to delete"),
});

// ─── Types ────────────────────────────────────────────────────────────────────

export type TransactionsListParams = z.infer<typeof TransactionsListSchema>;
export type TransactionsGetParams = z.infer<typeof TransactionsGetSchema>;
export type TransactionsCreateParams = z.infer<typeof TransactionsCreateSchema>;
export type TransactionsUpdateParams = z.infer<typeof TransactionsUpdateSchema>;
export type TransactionsDeleteParams = z.infer<typeof TransactionsDeleteSchema>;
export type TransactionJournalsGetParams = z.infer<typeof TransactionJournalsGetSchema>;
export type TransactionJournalsDeleteParams = z.infer<typeof TransactionJournalsDeleteSchema>;

// ─── Internal API types ───────────────────────────────────────────────────────

interface SplitAttributes {
  transaction_journal_id?: string;
  type?: string;
  date?: string;
  amount?: string;
  description?: string;
  currency_code?: string;
  currency_symbol?: string;
  foreign_amount?: string | null;
  foreign_currency_code?: string | null;
  source_name?: string | null;
  source_id?: string | null;
  destination_name?: string | null;
  destination_id?: string | null;
  category_name?: string | null;
  budget_name?: string | null;
  bill_name?: string | null;
  tags?: string[];
  notes?: string | null;
  reconciled?: boolean;
}

interface TransactionGroupAttributes {
  created_at?: string;
  updated_at?: string;
  user?: string;
  group_title?: string | null;
  transactions?: SplitAttributes[];
}

interface TransactionData {
  id: string;
  attributes: TransactionGroupAttributes;
}

interface TransactionResponse {
  data: TransactionData;
}

interface TransactionsListResponse {
  data: TransactionData[];
  meta?: {
    pagination?: {
      total: number;
      count: number;
      per_page: number;
      current_page: number;
      total_pages: number;
    };
  };
}

interface JournalAttributes {
  transaction_journal_id?: string;
  type?: string;
  date?: string;
  amount?: string;
  description?: string;
  currency_code?: string;
  currency_symbol?: string;
  source_name?: string | null;
  destination_name?: string | null;
  category_name?: string | null;
  tags?: string[];
  notes?: string | null;
}

interface JournalResponse {
  data: {
    id: string;
    attributes: JournalAttributes;
  };
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatSplit(split: SplitAttributes, index: number, total: number): string {
  const currency = split.currency_symbol ?? split.currency_code ?? "";
  const lines: string[] = [];

  if (total > 1) lines.push(`  **Split ${index + 1}:**`);
  if (split.transaction_journal_id)
    lines.push(`  Journal ID: ${split.transaction_journal_id}`);
  lines.push(`  Date: ${split.date ?? "—"}`);
  lines.push(`  Type: ${split.type ?? "—"}`);
  lines.push(`  Description: ${split.description ?? "—"}`);
  lines.push(`  Amount: ${currency} ${split.amount ?? "—"}`);
  if (split.foreign_amount)
    lines.push(
      `  Foreign Amount: ${split.foreign_currency_code ?? ""} ${split.foreign_amount}`
    );
  lines.push(`  Source: ${split.source_name ?? `[ID: ${split.source_id}]`}`);
  lines.push(`  Destination: ${split.destination_name ?? `[ID: ${split.destination_id}]`}`);
  if (split.category_name) lines.push(`  Category: ${split.category_name}`);
  if (split.budget_name) lines.push(`  Budget: ${split.budget_name}`);
  if (split.bill_name) lines.push(`  Bill: ${split.bill_name}`);
  if (split.tags?.length) lines.push(`  Tags: ${split.tags.join(", ")}`);
  if (split.notes) lines.push(`  Notes: ${split.notes}`);
  return lines.join("\n");
}

function formatTransaction(tx: TransactionData): string {
  const splits = tx.attributes.transactions ?? [];
  const lines: string[] = [`**ID:** ${tx.id}`];

  if (tx.attributes.group_title) {
    lines.push(`**Group Title:** ${tx.attributes.group_title}`);
  }
  if (splits.length > 1) {
    lines.push(`**Splits:** ${splits.length}`);
  }
  lines.push("");
  splits.forEach((split, i) => lines.push(formatSplit(split, i, splits.length)));

  return lines.join("\n");
}

function formatTransactionSummary(tx: TransactionData, index: number): string {
  const splits = tx.attributes.transactions ?? [];
  const first = splits[0];
  if (!first) return `${index}. [ID: ${tx.id}] (no data)`;
  const currency = first.currency_symbol ?? first.currency_code ?? "";
  const splitInfo = splits.length > 1 ? ` (${splits.length} splits)` : "";
  return `${index}. [ID: ${tx.id}] ${first.date ?? "—"} — ${first.description ?? "—"} — ${currency} ${first.amount ?? "—"}${splitInfo}`;
}

function paginationFooter(
  pagination: { current_page: number; total_pages: number } | undefined
): string {
  if (!pagination || pagination.current_page >= pagination.total_pages) return "";
  return `\nUse page=${pagination.current_page + 1} to see more.`;
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleTransactionsList(
  client: FireflyClient,
  params: TransactionsListParams
): Promise<CallToolResult> {
  try {
    const queryParams: Record<string, string> = {};
    if (params.start) queryParams.start = params.start;
    if (params.end) queryParams.end = params.end;
    if (params.type) queryParams.type = params.type;
    if (params.page) queryParams.page = String(params.page);

    const response = await client.get<TransactionsListResponse>("/transactions", queryParams);
    const transactions = response.data;
    const pagination = response.meta?.pagination;

    if (transactions.length === 0) {
      return { content: [{ type: "text", text: "No transactions found." }] };
    }

    const header = pagination
      ? `Found ${pagination.total} transaction(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${transactions.length} transaction(s):`;

    const lines = [header, ""];
    transactions.forEach((tx, i) => lines.push(formatTransactionSummary(tx, i + 1)));
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing transactions", error);
  }
}

export async function handleTransactionsGet(
  client: FireflyClient,
  params: TransactionsGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<TransactionResponse>(`/transactions/${params.id}`);
    return { content: [{ type: "text", text: formatTransaction(response.data) }] };
  } catch (error) {
    return errorResult(`getting transaction ${params.id}`, error);
  }
}

export async function handleTransactionsCreate(
  client: FireflyClient,
  params: TransactionsCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<TransactionResponse>("/transactions", params);
    const tx = response.data;
    return {
      content: [
        {
          type: "text",
          text: `Transaction created successfully.\n\n${formatTransaction(tx)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult("creating transaction", error);
  }
}

export async function handleTransactionsUpdate(
  client: FireflyClient,
  params: TransactionsUpdateParams
): Promise<CallToolResult> {
  try {
    const { id, ...body } = params;
    const response = await client.put<TransactionResponse>(`/transactions/${id}`, body);
    const tx = response.data;
    return {
      content: [
        {
          type: "text",
          text: `Transaction updated successfully.\n\n${formatTransaction(tx)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`updating transaction ${params.id}`, error);
  }
}

export async function handleTransactionsDelete(
  client: FireflyClient,
  params: TransactionsDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/transactions/${params.id}`);
    return {
      content: [
        { type: "text", text: `Transaction group ${params.id} deleted successfully.` },
      ],
    };
  } catch (error) {
    return errorResult(`deleting transaction ${params.id}`, error);
  }
}

export async function handleTransactionJournalsGet(
  client: FireflyClient,
  params: TransactionJournalsGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<JournalResponse>(
      `/transaction-journals/${params.journal_id}`
    );
    const journal = response.data;
    const a = journal.attributes;
    const currency = a.currency_symbol ?? a.currency_code ?? "";
    const lines = [
      `**Journal ID:** ${journal.id}`,
      `**Date:** ${a.date ?? "—"}`,
      `**Type:** ${a.type ?? "—"}`,
      `**Description:** ${a.description ?? "—"}`,
      `**Amount:** ${currency} ${a.amount ?? "—"}`,
    ];
    if (a.source_name) lines.push(`**Source:** ${a.source_name}`);
    if (a.destination_name) lines.push(`**Destination:** ${a.destination_name}`);
    if (a.category_name) lines.push(`**Category:** ${a.category_name}`);
    if (a.tags?.length) lines.push(`**Tags:** ${a.tags.join(", ")}`);
    if (a.notes) lines.push(`**Notes:** ${a.notes}`);

    return { content: [{ type: "text", text: lines.join("\n") }] };
  } catch (error) {
    return errorResult(`getting transaction journal ${params.journal_id}`, error);
  }
}

export async function handleTransactionJournalsDelete(
  client: FireflyClient,
  params: TransactionJournalsDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/transaction-journals/${params.journal_id}`);
    return {
      content: [
        {
          type: "text",
          text: `Transaction journal ${params.journal_id} deleted successfully.`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`deleting transaction journal ${params.journal_id}`, error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const transactionsListToolAnnotations = {
  title: "List Transactions",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const transactionsGetToolAnnotations = {
  title: "Get Transaction",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const transactionsCreateToolAnnotations = {
  title: "Create Transaction",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

export const transactionsUpdateToolAnnotations = {
  title: "Update Transaction",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const transactionsDeleteToolAnnotations = {
  title: "Delete Transaction",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};

export const transactionJournalsGetToolAnnotations = {
  title: "Get Transaction Journal",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const transactionJournalsDeleteToolAnnotations = {
  title: "Delete Transaction Journal",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};

// ─── Shared error helper ──────────────────────────────────────────────────────

function errorResult(action: string, error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text", text: `Error ${action}: ${message}` }],
    isError: true,
  };
}

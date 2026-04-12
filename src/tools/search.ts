import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { formatTransactionSummary, paginationFooter, errorResult } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const SearchTransactionsSchema = z.object({
  query: z
    .string()
    .min(1)
    .describe(
      "Search query. Supports operators: " +
      "account_is:<name>, source_account_contains:<text>, destination_account_contains:<text>, " +
      "amount_is:<n>, amount_more:<n>, amount_less:<n>, " +
      "date_is:<YYYY-MM-DD>, date_before:<YYYY-MM-DD>, date_after:<YYYY-MM-DD>, " +
      "created_at_on:<YYYY-MM-DD>, created_at_before:<YYYY-MM-DD>, created_at_after:<YYYY-MM-DD>, " +
      "updated_at_on:<YYYY-MM-DD>, updated_at_before:<YYYY-MM-DD>, updated_at_after:<YYYY-MM-DD>, " +
      "description_contains:<text>, description_starts:<text>, " +
      "category_is:<name>, budget_is:<name>, tag_is:<name>, " +
      "has_any_category:true/false, has_any_budget:true/false, has_any_tag:true/false, has_attachments:true/false. " +
      "Prefix with - to negate (e.g. -category_is:Vacation). Combine multiple operators with spaces."
    ),
  page: z.number().int().positive().optional().describe("Page number"),
});

export const SearchAccountsSchema = z.object({
  query: z.string().min(1).describe("Account name search query"),
  type: z
    .enum(["asset", "expense", "revenue", "liability", "cash"])
    .optional()
    .describe("Filter by account type"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export type SearchTransactionsParams = z.infer<typeof SearchTransactionsSchema>;
export type SearchAccountsParams = z.infer<typeof SearchAccountsSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface TransactionGroupAttributes {
  created_at?: string;
  updated_at?: string;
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

interface TransactionsSearchResponse {
  data: TransactionData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface AccountAttributes {
  name: string;
  type?: string;
  currency_code?: string;
  current_balance?: string;
}

interface AccountData {
  id: string;
  attributes: AccountAttributes;
}

interface AccountsSearchResponse {
  data: AccountData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleSearchTransactions(
  client: FireflyClient,
  params: SearchTransactionsParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = { query: params.query };
    if (params.page) q.page = String(params.page);

    const response = await client.get<TransactionsSearchResponse>("/search/transactions", q);
    const transactions = response.data;
    const pagination = response.meta?.pagination;

    if (transactions.length === 0) {
      return {
        content: [{ type: "text", text: `No transactions found for query: "${params.query}".` }],
      };
    }

    const header = pagination
      ? `Found ${pagination.total} transaction(s) for "${params.query}" (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${transactions.length} transaction(s) for "${params.query}":`;

    const lines = [header, ""];
    transactions.forEach((tx, i) => lines.push(formatTransactionSummary(tx, i + 1)));
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`searching transactions with query "${params.query}"`, error);
  }
}

export async function handleSearchAccounts(
  client: FireflyClient,
  params: SearchAccountsParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = { query: params.query, field: "name" };
    if (params.type) q.type = params.type;
    if (params.page) q.page = String(params.page);

    const response = await client.get<AccountsSearchResponse>("/search/accounts", q);
    const accounts = response.data;
    const pagination = response.meta?.pagination;

    if (accounts.length === 0) {
      return {
        content: [{ type: "text", text: `No accounts found for query: "${params.query}".` }],
      };
    }

    const header = pagination
      ? `Found ${pagination.total} account(s) for "${params.query}" (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${accounts.length} account(s) for "${params.query}":`;

    const lines = [header, ""];
    accounts.forEach((a, i) => {
      const attr = a.attributes;
      const balance = attr.current_balance ? ` — balance: ${attr.currency_code ?? ""} ${attr.current_balance}` : "";
      lines.push(`${i + 1}. [ID: ${a.id}] ${attr.name} (${attr.type ?? "—"})${balance}`);
    });
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`searching accounts with query "${params.query}"`, error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const searchTransactionsAnnotations = {
  title: "Search Transactions",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const searchAccountsAnnotations = {
  title: "Search Accounts",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

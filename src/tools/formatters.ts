/**
 * Shared formatting utilities for MCP tool responses.
 */

import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

interface TransactionSummaryAttributes {
  transactions?: Array<{
    date?: string;
    description?: string;
    amount?: string;
    currency_code?: string;
    currency_symbol?: string;
  }>;
}

interface TransactionSummaryData {
  id: string;
  attributes: TransactionSummaryAttributes;
}

export function formatTransactionSummary(tx: TransactionSummaryData, index: number): string {
  const splits = tx.attributes.transactions ?? [];
  const first = splits[0];
  if (!first) return `${index}. [ID: ${tx.id}] (no data)`;
  const currency = first.currency_symbol ?? first.currency_code ?? "";
  const splitInfo = splits.length > 1 ? ` (${splits.length} splits)` : "";
  return `${index}. [ID: ${tx.id}] ${first.date ?? "—"} — ${first.description ?? "—"} — ${currency} ${first.amount ?? "—"}${splitInfo}`;
}

export function paginationFooter(
  pagination: { current_page: number; total_pages: number } | undefined
): string {
  if (!pagination || pagination.current_page >= pagination.total_pages) return "";
  return `\nUse page=${pagination.current_page + 1} to see more.`;
}

export function errorResult(action: string, error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return { content: [{ type: "text", text: `Error ${action}: ${message}` }], isError: true };
}

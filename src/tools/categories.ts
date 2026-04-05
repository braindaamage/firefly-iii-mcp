import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { formatTransactionSummary, paginationFooter } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const CategoriesListSchema = z.object({
  page: z.number().int().positive().optional().describe("Page number"),
});

export const CategoriesGetSchema = z.object({
  id: z.string().min(1).describe("Category ID"),
});

export const CategoriesCreateSchema = z.object({
  name: z.string().min(1).describe("Category name"),
  notes: z.string().optional().describe("Notes"),
});

export const CategoriesUpdateSchema = z.object({
  id: z.string().min(1).describe("Category ID"),
  name: z.string().min(1).optional().describe("Category name"),
  notes: z.string().optional().describe("Notes"),
});

export const CategoriesDeleteSchema = z.object({
  id: z.string().min(1).describe("Category ID to delete"),
});

export const CategoriesTransactionsSchema = z.object({
  id: z.string().min(1).describe("Category ID"),
  start: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date (YYYY-MM-DD)"),
  type: z
    .enum(["withdrawal", "deposit", "transfer"])
    .optional()
    .describe("Filter by transaction type"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export type CategoriesListParams = z.infer<typeof CategoriesListSchema>;
export type CategoriesGetParams = z.infer<typeof CategoriesGetSchema>;
export type CategoriesCreateParams = z.infer<typeof CategoriesCreateSchema>;
export type CategoriesUpdateParams = z.infer<typeof CategoriesUpdateSchema>;
export type CategoriesDeleteParams = z.infer<typeof CategoriesDeleteSchema>;
export type CategoriesTransactionsParams = z.infer<typeof CategoriesTransactionsSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface CategoryAttributes {
  name: string;
  notes?: string | null;
  spent?: Array<{ currency_code: string; currency_symbol: string; sum: string }>;
  earned?: Array<{ currency_code: string; currency_symbol: string; sum: string }>;
}

interface CategoryData {
  id: string;
  attributes: CategoryAttributes;
}

interface CategoriesListResponse {
  data: CategoryData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface CategoryResponse {
  data: CategoryData;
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

function formatCategory(cat: CategoryData): string {
  const a = cat.attributes;
  const lines = [`**ID:** ${cat.id}`, `**Name:** ${a.name}`];
  if (a.notes) lines.push(`**Notes:** ${a.notes}`);
  if (a.spent?.length) {
    lines.push(`**Spent:** ${a.spent.map((s) => `${s.currency_symbol} ${s.sum}`).join(", ")}`);
  }
  if (a.earned?.length) {
    lines.push(`**Earned:** ${a.earned.map((e) => `${e.currency_symbol} ${e.sum}`).join(", ")}`);
  }
  return lines.join("\n");
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleCategoriesList(
  client: FireflyClient,
  params: CategoriesListParams
): Promise<CallToolResult> {
  try {
    const queryParams: Record<string, string> = {};
    if (params.page) queryParams.page = String(params.page);

    const response = await client.get<CategoriesListResponse>("/categories", queryParams);
    const categories = response.data;
    const pagination = response.meta?.pagination;

    if (categories.length === 0) {
      return { content: [{ type: "text", text: "No categories found." }] };
    }

    const header = pagination
      ? `Found ${pagination.total} categor${pagination.total === 1 ? "y" : "ies"} (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${categories.length} categor${categories.length === 1 ? "y" : "ies"}:`;

    const lines = [header, ""];
    categories.forEach((cat, i) => {
      lines.push(`${i + 1}. [ID: ${cat.id}] ${cat.attributes.name}`);
    });
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing categories", error);
  }
}

export async function handleCategoriesGet(
  client: FireflyClient,
  params: CategoriesGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<CategoryResponse>(`/categories/${params.id}`);
    return { content: [{ type: "text", text: formatCategory(response.data) }] };
  } catch (error) {
    return errorResult(`getting category ${params.id}`, error);
  }
}

export async function handleCategoriesCreate(
  client: FireflyClient,
  params: CategoriesCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<CategoryResponse>("/categories", params);
    return {
      content: [
        { type: "text", text: `Category created successfully.\n\n${formatCategory(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult("creating category", error);
  }
}

export async function handleCategoriesUpdate(
  client: FireflyClient,
  params: CategoriesUpdateParams
): Promise<CallToolResult> {
  try {
    const { id, ...body } = params;
    const response = await client.put<CategoryResponse>(`/categories/${id}`, body);
    return {
      content: [
        { type: "text", text: `Category updated successfully.\n\n${formatCategory(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult(`updating category ${params.id}`, error);
  }
}

export async function handleCategoriesDelete(
  client: FireflyClient,
  params: CategoriesDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/categories/${params.id}`);
    return { content: [{ type: "text", text: `Category ${params.id} deleted successfully.` }] };
  } catch (error) {
    return errorResult(`deleting category ${params.id}`, error);
  }
}

export async function handleCategoriesTransactions(
  client: FireflyClient,
  params: CategoriesTransactionsParams
): Promise<CallToolResult> {
  try {
    const queryParams: Record<string, string> = {};
    if (params.start) queryParams.start = params.start;
    if (params.end) queryParams.end = params.end;
    if (params.type) queryParams.type = params.type;
    if (params.page) queryParams.page = String(params.page);

    const response = await client.get<TransactionsListResponse>(
      `/categories/${params.id}/transactions`,
      queryParams
    );
    const transactions = response.data;
    const pagination = response.meta?.pagination;

    if (transactions.length === 0) {
      return {
        content: [{ type: "text", text: `No transactions found for category ${params.id}.` }],
      };
    }

    const header = pagination
      ? `Found ${pagination.total} transaction(s) for category ${params.id} (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${transactions.length} transaction(s) for category ${params.id}:`;

    const lines = [header, ""];
    transactions.forEach((tx, i) => lines.push(formatTransactionSummary(tx, i + 1)));
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`listing transactions for category ${params.id}`, error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const categoriesListAnnotations = {
  title: "List Categories",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const categoriesGetAnnotations = {
  title: "Get Category",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const categoriesCreateAnnotations = {
  title: "Create Category",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const categoriesUpdateAnnotations = {
  title: "Update Category",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const categoriesDeleteAnnotations = {
  title: "Delete Category",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};
export const categoriesTransactionsAnnotations = {
  title: "List Category Transactions",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

function errorResult(action: string, error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return { content: [{ type: "text", text: `Error ${action}: ${message}` }], isError: true };
}

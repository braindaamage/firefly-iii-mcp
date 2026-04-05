import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { formatTransactionSummary, paginationFooter } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const TagsListSchema = z.object({
  page: z.number().int().positive().optional().describe("Page number"),
});

export const TagsGetSchema = z.object({
  tag: z.string().min(1).describe("Tag name"),
});

export const TagsCreateSchema = z.object({
  tag: z.string().min(1).describe("Tag name"),
  date: z.string().optional().describe("Tag date (YYYY-MM-DD)"),
  description: z.string().optional().describe("Tag description"),
  latitude: z.number().optional().describe("Latitude for location tag"),
  longitude: z.number().optional().describe("Longitude for location tag"),
  zoom_level: z.number().int().optional().describe("Map zoom level"),
});

export const TagsUpdateSchema = z.object({
  tag: z.string().min(1).describe("Tag name to update"),
  date: z.string().optional().describe("Tag date (YYYY-MM-DD)"),
  description: z.string().optional().describe("Tag description"),
  latitude: z.number().optional().describe("Latitude"),
  longitude: z.number().optional().describe("Longitude"),
  zoom_level: z.number().int().optional().describe("Map zoom level"),
});

export const TagsDeleteSchema = z.object({
  tag: z.string().min(1).describe("Tag name to delete"),
});

export const TagsTransactionsSchema = z.object({
  tag: z.string().min(1).describe("Tag name"),
  start: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date (YYYY-MM-DD)"),
  type: z
    .enum(["withdrawal", "deposit", "transfer"])
    .optional()
    .describe("Filter by transaction type"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export type TagsListParams = z.infer<typeof TagsListSchema>;
export type TagsGetParams = z.infer<typeof TagsGetSchema>;
export type TagsCreateParams = z.infer<typeof TagsCreateSchema>;
export type TagsUpdateParams = z.infer<typeof TagsUpdateSchema>;
export type TagsDeleteParams = z.infer<typeof TagsDeleteSchema>;
export type TagsTransactionsParams = z.infer<typeof TagsTransactionsSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface TagAttributes {
  tag: string;
  date?: string | null;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  zoom_level?: number | null;
}

interface TagData {
  id: string;
  attributes: TagAttributes;
}

interface TagsListResponse {
  data: TagData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface TagResponse {
  data: TagData;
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

function formatTag(tag: TagData): string {
  const a = tag.attributes;
  const lines = [`**ID:** ${tag.id}`, `**Tag:** ${a.tag}`];
  if (a.date) lines.push(`**Date:** ${a.date}`);
  if (a.description) lines.push(`**Description:** ${a.description}`);
  if (a.latitude != null && a.longitude != null) {
    lines.push(`**Location:** ${a.latitude}, ${a.longitude} (zoom: ${a.zoom_level ?? "—"})`);
  }
  return lines.join("\n");
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleTagsList(
  client: FireflyClient,
  params: TagsListParams
): Promise<CallToolResult> {
  try {
    const queryParams: Record<string, string> = {};
    if (params.page) queryParams.page = String(params.page);

    const response = await client.get<TagsListResponse>("/tags", queryParams);
    const tags = response.data;
    const pagination = response.meta?.pagination;

    if (tags.length === 0) {
      return { content: [{ type: "text", text: "No tags found." }] };
    }

    const header = pagination
      ? `Found ${pagination.total} tag(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${tags.length} tag(s):`;

    const lines = [header, ""];
    tags.forEach((tag, i) => {
      lines.push(`${i + 1}. [ID: ${tag.id}] ${tag.attributes.tag}`);
    });
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing tags", error);
  }
}

export async function handleTagsGet(
  client: FireflyClient,
  params: TagsGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<TagResponse>(`/tags/${encodeURIComponent(params.tag)}`);
    return { content: [{ type: "text", text: formatTag(response.data) }] };
  } catch (error) {
    return errorResult(`getting tag "${params.tag}"`, error);
  }
}

export async function handleTagsCreate(
  client: FireflyClient,
  params: TagsCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<TagResponse>("/tags", params);
    return {
      content: [
        { type: "text", text: `Tag created successfully.\n\n${formatTag(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult("creating tag", error);
  }
}

export async function handleTagsUpdate(
  client: FireflyClient,
  params: TagsUpdateParams
): Promise<CallToolResult> {
  try {
    const { tag, ...body } = params;
    const response = await client.put<TagResponse>(`/tags/${encodeURIComponent(tag)}`, body);
    return {
      content: [
        { type: "text", text: `Tag updated successfully.\n\n${formatTag(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult(`updating tag "${params.tag}"`, error);
  }
}

export async function handleTagsDelete(
  client: FireflyClient,
  params: TagsDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/tags/${encodeURIComponent(params.tag)}`);
    return { content: [{ type: "text", text: `Tag "${params.tag}" deleted successfully.` }] };
  } catch (error) {
    return errorResult(`deleting tag "${params.tag}"`, error);
  }
}

export async function handleTagsTransactions(
  client: FireflyClient,
  params: TagsTransactionsParams
): Promise<CallToolResult> {
  try {
    const queryParams: Record<string, string> = {};
    if (params.start) queryParams.start = params.start;
    if (params.end) queryParams.end = params.end;
    if (params.type) queryParams.type = params.type;
    if (params.page) queryParams.page = String(params.page);

    const response = await client.get<TransactionsListResponse>(
      `/tags/${encodeURIComponent(params.tag)}/transactions`,
      queryParams
    );
    const transactions = response.data;
    const pagination = response.meta?.pagination;

    if (transactions.length === 0) {
      return {
        content: [{ type: "text", text: `No transactions found for tag "${params.tag}".` }],
      };
    }

    const header = pagination
      ? `Found ${pagination.total} transaction(s) for tag "${params.tag}" (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${transactions.length} transaction(s) for tag "${params.tag}":`;

    const lines = [header, ""];
    transactions.forEach((tx, i) => lines.push(formatTransactionSummary(tx, i + 1)));
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`listing transactions for tag "${params.tag}"`, error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const tagsListAnnotations = {
  title: "List Tags",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const tagsGetAnnotations = {
  title: "Get Tag",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const tagsCreateAnnotations = {
  title: "Create Tag",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const tagsUpdateAnnotations = {
  title: "Update Tag",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const tagsDeleteAnnotations = {
  title: "Delete Tag",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};
export const tagsTransactionsAnnotations = {
  title: "List Tag Transactions",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

function errorResult(action: string, error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return { content: [{ type: "text", text: `Error ${action}: ${message}` }], isError: true };
}

import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { paginationFooter, errorResult } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

const RepetitionSchema = z.object({
  type: z
    .enum(["daily", "weekly", "ndom", "monthly", "yearly"])
    .describe("Repetition type: daily, weekly, ndom (nth day of month), monthly, yearly"),
  moment: z.string().describe("Moment value (e.g. '1' for day 1 of month, '1,1' for first Monday)"),
  skip: z.number().int().nonnegative().optional().describe("Number of repetitions to skip"),
  weekend: z
    .number()
    .int()
    .min(1)
    .max(4)
    .optional()
    .describe("Weekend handling: 1=do nothing, 2=postpone to Monday, 3=move forward to Friday, 4=skip"),
});

const RecurrenceTransactionSchema = z.object({
  description: z.string().describe("Transaction description"),
  amount: z.string().describe("Transaction amount"),
  currency_code: z.string().optional().describe("Currency code"),
  source_id: z.string().optional().describe("Source account ID"),
  source_name: z.string().optional().describe("Source account name"),
  destination_id: z.string().optional().describe("Destination account ID"),
  destination_name: z.string().optional().describe("Destination account name"),
  category_name: z.string().optional().describe("Category name"),
  budget_id: z.string().optional().describe("Budget ID"),
  tags: z.array(z.string()).optional().describe("Tags"),
});

export const RecurrencesListSchema = z.object({
  page: z.number().int().positive().optional().describe("Page number"),
});

export const RecurrencesGetSchema = z.object({
  id: z.string().min(1).describe("Recurrence ID"),
});

export const RecurrencesCreateSchema = z.object({
  type: z.enum(["withdrawal", "deposit", "transfer"]).describe("Transaction type"),
  title: z.string().min(1).describe("Recurrence title"),
  description: z.string().optional().describe("Recurrence description"),
  first_date: z.string().describe("First occurrence date (YYYY-MM-DD)"),
  repeat_until: z.string().optional().describe("Stop repeating after this date (YYYY-MM-DD)"),
  nr_of_repetitions: z.number().int().positive().optional().describe("Total number of repetitions"),
  active: z.boolean().optional().describe("Whether the recurrence is active"),
  apply_rules: z.boolean().optional().describe("Whether to apply rules to generated transactions"),
  notes: z.string().optional().describe("Notes"),
  repetitions: z.array(RepetitionSchema).describe("Repetition schedule"),
  transactions: z.array(RecurrenceTransactionSchema).describe("Transaction template(s)"),
});

export const RecurrencesUpdateSchema = z.object({
  id: z.string().min(1).describe("Recurrence ID"),
  title: z.string().min(1).optional().describe("Recurrence title"),
  description: z.string().optional().describe("Recurrence description"),
  first_date: z.string().optional().describe("First occurrence date (YYYY-MM-DD)"),
  repeat_until: z.string().optional().describe("Stop repeating after this date (YYYY-MM-DD)"),
  nr_of_repetitions: z.number().int().positive().optional().describe("Total number of repetitions"),
  active: z.boolean().optional().describe("Whether the recurrence is active"),
  apply_rules: z.boolean().optional().describe("Whether to apply rules to generated transactions"),
  notes: z.string().optional().describe("Notes"),
  repetitions: z.array(RepetitionSchema).optional().describe("Repetition schedule"),
  transactions: z.array(RecurrenceTransactionSchema).optional().describe("Transaction template(s)"),
});

export const RecurrencesDeleteSchema = z.object({
  id: z.string().min(1).describe("Recurrence ID"),
});

export const RecurrencesTriggerSchema = z.object({
  date: z.string().optional().describe("Date to trigger for (YYYY-MM-DD, defaults to today)"),
});

export type RecurrencesListParams = z.infer<typeof RecurrencesListSchema>;
export type RecurrencesGetParams = z.infer<typeof RecurrencesGetSchema>;
export type RecurrencesCreateParams = z.infer<typeof RecurrencesCreateSchema>;
export type RecurrencesUpdateParams = z.infer<typeof RecurrencesUpdateSchema>;
export type RecurrencesDeleteParams = z.infer<typeof RecurrencesDeleteSchema>;
export type RecurrencesTriggerParams = z.infer<typeof RecurrencesTriggerSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface RepetitionAttributes {
  type: string;
  moment: string;
  skip?: number;
  weekend?: number;
  description?: string;
  occurrences?: string[];
}

interface RecurrenceTransactionAttributes {
  description: string;
  amount?: string;
  currency_code?: string;
  source_name?: string;
  destination_name?: string;
}

interface RecurrenceAttributes {
  type?: string;
  title: string;
  description?: string | null;
  first_date?: string;
  latest_date?: string | null;
  repeat_until?: string | null;
  nr_of_repetitions?: number | null;
  active?: boolean;
  apply_rules?: boolean;
  notes?: string | null;
  repetitions?: RepetitionAttributes[];
  transactions?: RecurrenceTransactionAttributes[];
}

interface RecurrenceData {
  id: string;
  attributes: RecurrenceAttributes;
}

interface RecurrencesListResponse {
  data: RecurrenceData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface RecurrenceResponse {
  data: RecurrenceData;
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatRecurrence(rec: RecurrenceData): string {
  const a = rec.attributes;
  const lines = [
    `**ID:** ${rec.id}`,
    `**Title:** ${a.title}`,
    `**Type:** ${a.type ?? "—"}`,
    `**Active:** ${a.active ?? false}`,
    `**First Date:** ${a.first_date ?? "—"}`,
  ];
  if (a.repeat_until) lines.push(`**Repeat Until:** ${a.repeat_until}`);
  if (a.nr_of_repetitions) lines.push(`**Max Repetitions:** ${a.nr_of_repetitions}`);
  if (a.description) lines.push(`**Description:** ${a.description}`);
  if (a.repetitions?.length) {
    lines.push(`**Repetitions:** ${a.repetitions.map((r) => `${r.type}/${r.moment}`).join(", ")}`);
  }
  return lines.join("\n");
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleRecurrencesList(
  client: FireflyClient,
  params: RecurrencesListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.page) q.page = String(params.page);

    const response = await client.get<RecurrencesListResponse>("/recurrences", q);
    const recs = response.data;
    const pagination = response.meta?.pagination;

    if (recs.length === 0) {
      return { content: [{ type: "text", text: "No recurrences found." }] };
    }

    const header = pagination
      ? `Found ${pagination.total} recurrence(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${recs.length} recurrence(s):`;

    const lines = [header, ""];
    recs.forEach((r, i) =>
      lines.push(
        `${i + 1}. [ID: ${r.id}] ${r.attributes.title} (active: ${r.attributes.active ?? false}, first: ${r.attributes.first_date ?? "—"})`
      )
    );
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing recurrences", error);
  }
}

export async function handleRecurrencesGet(
  client: FireflyClient,
  params: RecurrencesGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<RecurrenceResponse>(`/recurrences/${params.id}`);
    return { content: [{ type: "text", text: formatRecurrence(response.data) }] };
  } catch (error) {
    return errorResult(`getting recurrence ${params.id}`, error);
  }
}

export async function handleRecurrencesCreate(
  client: FireflyClient,
  params: RecurrencesCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<RecurrenceResponse>("/recurrences", params);
    return {
      content: [
        {
          type: "text",
          text: `Recurrence created successfully.\n\n${formatRecurrence(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult("creating recurrence", error);
  }
}

export async function handleRecurrencesUpdate(
  client: FireflyClient,
  params: RecurrencesUpdateParams
): Promise<CallToolResult> {
  try {
    const { id, ...body } = params;
    const response = await client.put<RecurrenceResponse>(`/recurrences/${id}`, body);
    return {
      content: [
        {
          type: "text",
          text: `Recurrence updated successfully.\n\n${formatRecurrence(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`updating recurrence ${params.id}`, error);
  }
}

export async function handleRecurrencesDelete(
  client: FireflyClient,
  params: RecurrencesDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/recurrences/${params.id}`);
    return {
      content: [{ type: "text", text: `Recurrence ${params.id} deleted successfully.` }],
    };
  } catch (error) {
    return errorResult(`deleting recurrence ${params.id}`, error);
  }
}

export async function handleRecurrencesTrigger(
  client: FireflyClient,
  params: RecurrencesTriggerParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.date) q.date = params.date;

    await client.post("/recurrences/trigger", {}, q);
    return {
      content: [{ type: "text", text: "Recurrences triggered successfully." }],
    };
  } catch (error) {
    return errorResult("triggering recurrences", error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const recurrencesListAnnotations = {
  title: "List Recurrences",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const recurrencesGetAnnotations = {
  title: "Get Recurrence",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const recurrencesCreateAnnotations = {
  title: "Create Recurrence",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const recurrencesUpdateAnnotations = {
  title: "Update Recurrence",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const recurrencesDeleteAnnotations = {
  title: "Delete Recurrence",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};
export const recurrencesTriggerAnnotations = {
  title: "Trigger Recurrences",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

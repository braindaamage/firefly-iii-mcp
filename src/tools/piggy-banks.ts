import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { paginationFooter, errorResult } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const PiggyBanksListSchema = z.object({
  page: z.number().int().positive().optional().describe("Page number"),
});

export const PiggyBanksGetSchema = z.object({
  id: z.string().min(1).describe("Piggy bank ID"),
});

export const PiggyBanksCreateSchema = z.object({
  name: z.string().min(1).describe("Piggy bank name"),
  account_id: z.string().min(1).describe("Asset account ID to link to"),
  target_amount: z.string().optional().describe("Savings target amount"),
  current_amount: z.string().optional().describe("Current saved amount"),
  start_date: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  target_date: z.string().optional().describe("Target date to reach goal (YYYY-MM-DD)"),
  notes: z.string().optional().describe("Notes"),
});

export const PiggyBanksUpdateSchema = z.object({
  id: z.string().min(1).describe("Piggy bank ID"),
  name: z.string().min(1).optional().describe("Piggy bank name"),
  account_id: z.string().optional().describe("Asset account ID"),
  target_amount: z.string().optional().describe("Savings target amount"),
  current_amount: z.string().optional().describe("Current saved amount"),
  start_date: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  target_date: z.string().optional().describe("Target date (YYYY-MM-DD)"),
  notes: z.string().optional().describe("Notes"),
});

export const PiggyBanksDeleteSchema = z.object({
  id: z.string().min(1).describe("Piggy bank ID"),
});

export const PiggyBanksEventsSchema = z.object({
  id: z.string().min(1).describe("Piggy bank ID"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export type PiggyBanksListParams = z.infer<typeof PiggyBanksListSchema>;
export type PiggyBanksGetParams = z.infer<typeof PiggyBanksGetSchema>;
export type PiggyBanksCreateParams = z.infer<typeof PiggyBanksCreateSchema>;
export type PiggyBanksUpdateParams = z.infer<typeof PiggyBanksUpdateSchema>;
export type PiggyBanksDeleteParams = z.infer<typeof PiggyBanksDeleteSchema>;
export type PiggyBanksEventsParams = z.infer<typeof PiggyBanksEventsSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface PiggyBankAttributes {
  name: string;
  account_id?: string;
  account_name?: string;
  target_amount?: string | null;
  current_amount?: string | null;
  percentage?: number | null;
  start_date?: string | null;
  target_date?: string | null;
  notes?: string | null;
}

interface PiggyBankData {
  id: string;
  attributes: PiggyBankAttributes;
}

interface PiggyBanksListResponse {
  data: PiggyBankData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface PiggyBankResponse {
  data: PiggyBankData;
}

interface PiggyBankEventAttributes {
  created_at?: string;
  updated_at?: string;
  user_id?: string;
  transaction_journal_id?: string;
  transaction_group_id?: string;
  amount?: string;
  currency_code?: string;
  currency_symbol?: string;
}

interface PiggyBankEventData {
  id: string;
  attributes: PiggyBankEventAttributes;
}

interface PiggyBankEventsResponse {
  data: PiggyBankEventData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatPiggyBank(pb: PiggyBankData): string {
  const a = pb.attributes;
  const lines = [
    `**ID:** ${pb.id}`,
    `**Name:** ${a.name}`,
  ];
  if (a.account_name) lines.push(`**Account:** ${a.account_name}`);
  if (a.target_amount) lines.push(`**Target:** ${a.target_amount}`);
  if (a.current_amount) lines.push(`**Saved:** ${a.current_amount}`);
  if (a.percentage != null) lines.push(`**Progress:** ${a.percentage}%`);
  if (a.start_date) lines.push(`**Start:** ${a.start_date}`);
  if (a.target_date) lines.push(`**Target Date:** ${a.target_date}`);
  if (a.notes) lines.push(`**Notes:** ${a.notes}`);
  return lines.join("\n");
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handlePiggyBanksList(
  client: FireflyClient,
  params: PiggyBanksListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.page) q.page = String(params.page);

    const response = await client.get<PiggyBanksListResponse>("/piggy-banks", q);
    const pbs = response.data;
    const pagination = response.meta?.pagination;

    if (pbs.length === 0) {
      return { content: [{ type: "text", text: "No piggy banks found." }] };
    }

    const header = pagination
      ? `Found ${pagination.total} piggy bank(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${pbs.length} piggy bank(s):`;

    const lines = [header, ""];
    pbs.forEach((pb, i) => {
      const a = pb.attributes;
      const progress = a.current_amount && a.target_amount
        ? ` — ${a.current_amount}/${a.target_amount}`
        : "";
      lines.push(`${i + 1}. [ID: ${pb.id}] ${a.name}${progress}`);
    });
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing piggy banks", error);
  }
}

export async function handlePiggyBanksGet(
  client: FireflyClient,
  params: PiggyBanksGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<PiggyBankResponse>(`/piggy-banks/${params.id}`);
    return { content: [{ type: "text", text: formatPiggyBank(response.data) }] };
  } catch (error) {
    return errorResult(`getting piggy bank ${params.id}`, error);
  }
}

export async function handlePiggyBanksCreate(
  client: FireflyClient,
  params: PiggyBanksCreateParams
): Promise<CallToolResult> {
  try {
    const { account_id, ...rest } = params;
    const body = {
      ...rest,
      accounts: [{ account_id }],
      start_date: rest.start_date ?? new Date().toISOString().split("T")[0],
      transaction_currency_code: "EUR",
      target_amount: rest.target_amount ?? "0.00",
    };
    const response = await client.post<PiggyBankResponse>("/piggy-banks", body);
    return {
      content: [
        { type: "text", text: `Piggy bank created successfully.\n\n${formatPiggyBank(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult("creating piggy bank", error);
  }
}

export async function handlePiggyBanksUpdate(
  client: FireflyClient,
  params: PiggyBanksUpdateParams
): Promise<CallToolResult> {
  try {
    const { id, ...body } = params;
    const response = await client.put<PiggyBankResponse>(`/piggy-banks/${id}`, body);
    return {
      content: [
        { type: "text", text: `Piggy bank updated successfully.\n\n${formatPiggyBank(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult(`updating piggy bank ${params.id}`, error);
  }
}

export async function handlePiggyBanksDelete(
  client: FireflyClient,
  params: PiggyBanksDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/piggy-banks/${params.id}`);
    return { content: [{ type: "text", text: `Piggy bank ${params.id} deleted successfully.` }] };
  } catch (error) {
    return errorResult(`deleting piggy bank ${params.id}`, error);
  }
}

export async function handlePiggyBanksEvents(
  client: FireflyClient,
  params: PiggyBanksEventsParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.page) q.page = String(params.page);

    const response = await client.get<PiggyBankEventsResponse>(
      `/piggy-banks/${params.id}/events`,
      q
    );
    const events = response.data;
    const pagination = response.meta?.pagination;

    if (events.length === 0) {
      return {
        content: [{ type: "text", text: `No events found for piggy bank ${params.id}.` }],
      };
    }

    const header = pagination
      ? `Found ${pagination.total} event(s) for piggy bank ${params.id} (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${events.length} event(s) for piggy bank ${params.id}:`;

    const lines = [header, ""];
    events.forEach((ev, i) => {
      const a = ev.attributes;
      const currency = a.currency_symbol ?? a.currency_code ?? "";
      lines.push(`${i + 1}. [ID: ${ev.id}] ${a.created_at ?? "—"} — ${currency} ${a.amount ?? "—"}`);
    });
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`listing events for piggy bank ${params.id}`, error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const piggyBanksListAnnotations = {
  title: "List Piggy Banks",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const piggyBanksGetAnnotations = {
  title: "Get Piggy Bank",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const piggyBanksCreateAnnotations = {
  title: "Create Piggy Bank",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const piggyBanksUpdateAnnotations = {
  title: "Update Piggy Bank",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const piggyBanksDeleteAnnotations = {
  title: "Delete Piggy Bank",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};
export const piggyBanksEventsAnnotations = {
  title: "List Piggy Bank Events",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

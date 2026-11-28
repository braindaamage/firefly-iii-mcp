import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { formatTransactionSummary, paginationFooter, errorResult } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const SkipField = z
  .number()
  .int()
  .min(0)
  .max(31)
  .optional()
  .describe(
    "Number of periods to skip between occurrences (0-31): 0 = every period, 1 = every other period (e.g. monthly + skip 1 = every 2 months), 2 = one in three..."
  );
const GROUP_TITLE_DESC =
  "Group (object group) title. Creates the group if it does not exist or reuses an existing one with that title. Pass an empty string to remove the bill from its group";

const END_DATE_DESC =
  "Date (YYYY-MM-DD) after which the bill no longer applies; must be after the start date";
const EXT_DATE_DESC =
  "Renewal/extension date (YYYY-MM-DD): when the subscription must be renewed or extended; must be after the start date";
const NO_CLEAR =
  '. WARNING: Firefly III\'s API cannot clear this date (null and "" are rejected with 422); it can only be changed to another date or removed in the web UI';

const RangeStart = z
  .string()
  .regex(DATE_RE, "Use YYYY-MM-DD")
  .optional()
  .describe(
    "Range start (YYYY-MM-DD). With start AND end, Firefly III computes pay_dates (expected dates in the range), paid_dates (linked payments in the range) and next_expected_match"
  );
const RangeEnd = z
  .string()
  .regex(DATE_RE, "Use YYYY-MM-DD")
  .optional()
  .describe("Range end (YYYY-MM-DD)");

export const BillsListSchema = z.object({
  start: RangeStart,
  end: RangeEnd,
  page: z.number().int().positive().optional().describe("Page number"),
});

export const BillsGetSchema = z.object({
  id: z.string().min(1).describe("Bill ID"),
  start: RangeStart,
  end: RangeEnd,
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
  active: z
    .boolean()
    .default(true)
    .describe(
      "Whether the bill is active. Defaults to true: Firefly III creates bills INACTIVE when this field is omitted, so the tool sends true unless you pass false"
    ),
  currency_id: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("Currency ID (alternative to currency_code)"),
  skip: SkipField,
  end_date: z.string().regex(DATE_RE, "Use YYYY-MM-DD").optional().describe(END_DATE_DESC),
  extension_date: z.string().regex(DATE_RE, "Use YYYY-MM-DD").optional().describe(EXT_DATE_DESC),
  object_group_id: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("ID of an existing group to place the bill in"),
  object_group_title: z.string().optional().describe(GROUP_TITLE_DESC),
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
  active: z.boolean().optional().describe("Whether the bill is active (omit to leave unchanged)"),
  currency_id: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("Currency ID (alternative to currency_code)"),
  skip: SkipField,
  end_date: z
    .string()
    .regex(DATE_RE, "Use YYYY-MM-DD")
    .optional()
    .describe(END_DATE_DESC + NO_CLEAR),
  extension_date: z
    .string()
    .regex(DATE_RE, "Use YYYY-MM-DD")
    .optional()
    .describe(EXT_DATE_DESC + NO_CLEAR),
  object_group_id: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("ID of an existing group to place the bill in"),
  object_group_title: z.string().optional().describe(GROUP_TITLE_DESC),
  order: z.number().int().min(0).optional().describe("Display order of the bill (0 or greater)"),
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
export type BillsCreateParams = z.input<typeof BillsCreateSchema>;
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
  skip?: number;
  end_date?: string | null;
  extension_date?: string | null;
  order?: number;
  object_group_id?: string | null;
  object_group_title?: string | null;
  next_expected_match?: string | null;
  next_expected_match_diff?: string | null;
  pay_dates?: string[];
  paid_dates?: Array<{
    date: string;
    transaction_journal_id?: string;
    transaction_group_id?: string;
    amount?: string;
    currency_symbol?: string;
  }>;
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

function summarize(items: string[], max = 5): string {
  const shown = items.slice(0, max).join(", ");
  return items.length > max ? `${shown} … (+${items.length - max} more)` : shown;
}

function day(d: string): string {
  return d.slice(0, 10);
}

function formatPaid(p: NonNullable<BillAttributes["paid_dates"]>[number]): string {
  const amount = p.amount ? ` ${p.currency_symbol ?? ""}${p.amount}` : "";
  const tx = p.transaction_group_id ? ` [tx ${p.transaction_group_id}]` : "";
  return `${day(p.date)}${amount}${tx}`;
}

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
  if (a.date) lines.push(`**Start date:** ${a.date}`);
  if (a.skip !== undefined && a.skip !== null) lines.push(`**Skip:** ${a.skip}`);
  if (a.end_date) lines.push(`**End date:** ${a.end_date}`);
  if (a.extension_date) lines.push(`**Extension date:** ${a.extension_date}`);
  if (a.object_group_title) {
    lines.push(
      `**Group:** ${a.object_group_title}${a.object_group_id ? ` (ID: ${a.object_group_id})` : ""}`
    );
  }
  if (a.order) lines.push(`**Order:** ${a.order}`);
  if (a.next_expected_match) {
    const diff = a.next_expected_match_diff ? ` (${a.next_expected_match_diff})` : "";
    lines.push(`**Next expected match:** ${a.next_expected_match}${diff}`);
  }
  if (a.pay_dates && a.pay_dates.length > 0)
    lines.push(`**Pay dates:** ${summarize(a.pay_dates.map(day))}`);
  if (a.paid_dates && a.paid_dates.length > 0) {
    lines.push(`**Paid dates:** ${summarize(a.paid_dates.map(formatPaid))}`);
  }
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
      const inactive = a.active === false ? " [inactive]" : "";
      lines.push(
        `${i + 1}. [ID: ${b.id}] ${a.name} — ${currency} ${a.amount_min ?? "—"}–${a.amount_max ?? "—"} (${a.repeat_freq ?? "—"})${inactive}`
      );
      if (a.next_expected_match) {
        const diff = a.next_expected_match_diff ? ` (${a.next_expected_match_diff})` : "";
        lines.push(`   Next expected: ${day(a.next_expected_match)}${diff}`);
      }
      if (a.pay_dates && a.pay_dates.length > 0) {
        lines.push(`   Expected in range: ${summarize(a.pay_dates.map(day))}`);
      }
      if (a.paid_dates && a.paid_dates.length > 0) {
        lines.push(`   Paid in range: ${summarize(a.paid_dates.map(formatPaid))}`);
      }
    });
    if (!(params.start && params.end)) {
      lines.push("", "(Pass start and end to include expected/paid dates per bill.)");
    }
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
    const q: Record<string, string> = {};
    if (params.start) q.start = params.start;
    if (params.end) q.end = params.end;
    const response = await client.get<BillResponse>(`/bills/${params.id}`, q);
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
    const response = await client.post<BillResponse>("/bills", {
      ...params,
      active: params.active ?? true,
    });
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
      lines.push(
        `${i + 1}. [ID: ${r.id}] ${r.attributes.title} (active: ${r.attributes.active ?? false})`
      )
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

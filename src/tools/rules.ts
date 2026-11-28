import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { paginationFooter, errorResult } from "./formatters.js";

// ─── Sub-schemas ──────────────────────────────────────────────────────────────

const RuleTriggerSchema = z.object({
  type: z.string().describe(
    "Trigger type (e.g. description_contains, amount_more). Subscription/bill matching: transaction_type (value withdrawal), destination_account_is (account name), destination_account_id, amount_is, amount_less, amount_more, currency_is (code like EUR or name like Euro)"
  ),
  value: z.string().describe("Trigger value"),
  active: z.boolean().optional().describe("Whether trigger is active"),
  stop_processing: z.boolean().optional().describe("Stop processing after this trigger"),
  order: z.number().int().optional().describe("Order"),
});

const RuleActionSchema = z.object({
  type: z.string().describe(
    "Action type (e.g. set_category, add_tag, link_to_bill). link_to_bill links the transaction to a bill/subscription: value = exact bill name"
  ),
  value: z.string().optional().describe("Action value"),
  active: z.boolean().optional().describe("Whether action is active"),
  stop_processing: z.boolean().optional().describe("Stop processing after this action"),
  order: z.number().int().optional().describe("Order"),
});

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const RulesListSchema = z.object({
  page: z.number().int().positive().optional().describe("Page number"),
});

export const RulesGetSchema = z.object({
  id: z.string().min(1).describe("Rule ID"),
});

export const RulesCreateSchema = z.object({
  title: z.string().min(1).describe("Rule title"),
  rule_group_id: z.string().min(1).describe("Rule group ID this rule belongs to"),
  trigger: z
    .enum(["store-journal", "update-journal"])
    .describe("When to fire the rule: store-journal or update-journal"),
  active: z.boolean().optional().describe("Whether the rule is active"),
  strict: z.boolean().optional().describe("All triggers must match (strict mode)"),
  stop_processing: z
    .boolean()
    .optional()
    .describe("Stop processing other rules after this one fires"),
  order: z.number().int().optional().describe("Rule order within the group"),
  triggers: z.array(RuleTriggerSchema).describe("List of trigger conditions"),
  actions: z.array(RuleActionSchema).describe("List of actions to perform when rule fires"),
});

export const RulesUpdateSchema = z.object({
  id: z.string().min(1).describe("Rule ID"),
  title: z.string().min(1).optional().describe("Rule title"),
  rule_group_id: z.string().optional().describe("Rule group ID"),
  trigger: z.enum(["store-journal", "update-journal"]).optional(),
  active: z.boolean().optional(),
  strict: z.boolean().optional(),
  stop_processing: z.boolean().optional(),
  order: z.number().int().optional(),
  triggers: z.array(RuleTriggerSchema).optional(),
  actions: z.array(RuleActionSchema).optional(),
});

export const RulesDeleteSchema = z.object({
  id: z.string().min(1).describe("Rule ID to delete"),
});

const RulesTestTriggerSchema = z.object({
  id: z.string().min(1).describe("Rule ID"),
  start: z.string().optional().describe("Start date for transactions to test (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date for transactions to test (YYYY-MM-DD)"),
  accounts: z
    .array(z.string())
    .optional()
    .describe("Account IDs to limit the test/trigger scope"),
});

export const RulesTestSchema = RulesTestTriggerSchema;
export const RulesTriggerSchema = RulesTestTriggerSchema;

export const RuleGroupsListSchema = z.object({
  page: z.number().int().positive().optional().describe("Page number"),
});

export const RuleGroupsGetSchema = z.object({
  id: z.string().min(1).describe("Rule group ID"),
});

export const RuleGroupsCreateSchema = z.object({
  title: z.string().min(1).describe("Rule group title"),
  description: z.string().optional().describe("Rule group description"),
  active: z.boolean().optional().describe("Whether the rule group is active"),
  order: z.number().int().optional().describe("Display order"),
});

export const RuleGroupsUpdateSchema = z.object({
  id: z.string().min(1).describe("Rule group ID"),
  title: z.string().min(1).optional().describe("Rule group title"),
  description: z.string().optional().describe("Rule group description"),
  active: z.boolean().optional(),
  order: z.number().int().optional(),
});

export const RuleGroupsDeleteSchema = z.object({
  id: z.string().min(1).describe("Rule group ID to delete"),
});

export const RuleGroupsRulesSchema = z.object({
  id: z.string().min(1).describe("Rule group ID"),
  page: z.number().int().positive().optional().describe("Page number"),
});

const RuleGroupsTestTriggerSchema = z.object({
  id: z.string().min(1).describe("Rule group ID"),
  start: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date (YYYY-MM-DD)"),
  accounts: z.array(z.string()).optional().describe("Account IDs to limit scope"),
});

export const RuleGroupsTestSchema = RuleGroupsTestTriggerSchema;
export const RuleGroupsTriggerSchema = RuleGroupsTestTriggerSchema;

// ─── Types ────────────────────────────────────────────────────────────────────

export type RulesListParams = z.infer<typeof RulesListSchema>;
export type RulesGetParams = z.infer<typeof RulesGetSchema>;
export type RulesCreateParams = z.infer<typeof RulesCreateSchema>;
export type RulesUpdateParams = z.infer<typeof RulesUpdateSchema>;
export type RulesDeleteParams = z.infer<typeof RulesDeleteSchema>;
export type RulesTestParams = z.infer<typeof RulesTestSchema>;
export type RulesTriggerParams = z.infer<typeof RulesTriggerSchema>;
export type RuleGroupsListParams = z.infer<typeof RuleGroupsListSchema>;
export type RuleGroupsGetParams = z.infer<typeof RuleGroupsGetSchema>;
export type RuleGroupsCreateParams = z.infer<typeof RuleGroupsCreateSchema>;
export type RuleGroupsUpdateParams = z.infer<typeof RuleGroupsUpdateSchema>;
export type RuleGroupsDeleteParams = z.infer<typeof RuleGroupsDeleteSchema>;
export type RuleGroupsRulesParams = z.infer<typeof RuleGroupsRulesSchema>;
export type RuleGroupsTestParams = z.infer<typeof RuleGroupsTestSchema>;
export type RuleGroupsTriggerParams = z.infer<typeof RuleGroupsTriggerSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface RuleTriggerData {
  type: string;
  value: string;
  active?: boolean;
  stop_processing?: boolean;
  order?: number;
}

interface RuleActionData {
  type: string;
  value?: string;
  active?: boolean;
  stop_processing?: boolean;
  order?: number;
}

interface RuleAttributes {
  title: string;
  rule_group_id?: string;
  rule_group_title?: string;
  order?: number;
  trigger?: string;
  active?: boolean;
  strict?: boolean;
  stop_processing?: boolean;
  triggers?: RuleTriggerData[];
  actions?: RuleActionData[];
}

interface RuleData {
  id: string;
  attributes: RuleAttributes;
}

interface RulesListResponse {
  data: RuleData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface RuleResponse {
  data: RuleData;
}

interface RuleGroupAttributes {
  title: string;
  description?: string | null;
  active?: boolean;
  order?: number;
}

interface RuleGroupData {
  id: string;
  attributes: RuleGroupAttributes;
}

interface RuleGroupsListResponse {
  data: RuleGroupData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface RuleGroupResponse {
  data: RuleGroupData;
}

interface TransactionData {
  id: string;
  attributes: { transactions?: Array<{ description?: string; amount?: string; date?: string }> };
}

interface TransactionsTestResponse {
  data: TransactionData[];
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatRule(rule: RuleData): string {
  const a = rule.attributes;
  const lines = [
    `**ID:** ${rule.id}`,
    `**Title:** ${a.title}`,
    `**Group:** ${a.rule_group_title ?? a.rule_group_id ?? "—"}`,
    `**Trigger:** ${a.trigger ?? "—"}`,
    `**Active:** ${a.active ?? false}`,
    `**Strict:** ${a.strict ?? false}`,
    `**Stop processing:** ${a.stop_processing ?? false}`,
  ];
  if (a.triggers?.length) {
    lines.push(`**Triggers (${a.triggers.length}):**`);
    a.triggers.forEach((t, i) => lines.push(`  ${i + 1}. ${t.type}: "${t.value}"`));
  }
  if (a.actions?.length) {
    lines.push(`**Actions (${a.actions.length}):**`);
    a.actions.forEach((ac, i) =>
      lines.push(`  ${i + 1}. ${ac.type}${ac.value ? `: "${ac.value}"` : ""}`)
    );
  }
  return lines.join("\n");
}

function formatRuleGroup(group: RuleGroupData): string {
  const a = group.attributes;
  const lines = [
    `**ID:** ${group.id}`,
    `**Title:** ${a.title}`,
    `**Active:** ${a.active ?? false}`,
  ];
  if (a.description) lines.push(`**Description:** ${a.description}`);
  return lines.join("\n");
}

function buildTestTriggerQuery(
  params: RulesTestParams | RuleGroupsTestParams
): Record<string, string | string[]> {
  const q: Record<string, string | string[]> = {};
  if (params.start) q.start = params.start;
  if (params.end) q.end = params.end;
  if (params.accounts?.length) q["accounts[]"] = params.accounts;
  return q;
}

// ─── Rule Group Handlers ──────────────────────────────────────────────────────

export async function handleRuleGroupsList(
  client: FireflyClient,
  params: RuleGroupsListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.page) q.page = String(params.page);
    const response = await client.get<RuleGroupsListResponse>("/rule-groups", q);
    const groups = response.data;
    const pagination = response.meta?.pagination;

    if (groups.length === 0) return { content: [{ type: "text", text: "No rule groups found." }] };

    const header = pagination
      ? `Found ${pagination.total} rule group(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${groups.length} rule group(s):`;

    const lines = [header, ""];
    groups.forEach((g, i) =>
      lines.push(`${i + 1}. [ID: ${g.id}] ${g.attributes.title} (active: ${g.attributes.active ?? false})`)
    );
    lines.push(paginationFooter(pagination));
    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing rule groups", error);
  }
}

export async function handleRuleGroupsGet(
  client: FireflyClient,
  params: RuleGroupsGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<RuleGroupResponse>(`/rule-groups/${params.id}`);
    return { content: [{ type: "text", text: formatRuleGroup(response.data) }] };
  } catch (error) {
    return errorResult(`getting rule group ${params.id}`, error);
  }
}

export async function handleRuleGroupsCreate(
  client: FireflyClient,
  params: RuleGroupsCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<RuleGroupResponse>("/rule-groups", params);
    return {
      content: [
        { type: "text", text: `Rule group created successfully.\n\n${formatRuleGroup(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult("creating rule group", error);
  }
}

export async function handleRuleGroupsUpdate(
  client: FireflyClient,
  params: RuleGroupsUpdateParams
): Promise<CallToolResult> {
  try {
    const { id, ...body } = params;
    const response = await client.put<RuleGroupResponse>(`/rule-groups/${id}`, body);
    return {
      content: [
        { type: "text", text: `Rule group updated successfully.\n\n${formatRuleGroup(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult(`updating rule group ${params.id}`, error);
  }
}

export async function handleRuleGroupsDelete(
  client: FireflyClient,
  params: RuleGroupsDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/rule-groups/${params.id}`);
    return { content: [{ type: "text", text: `Rule group ${params.id} deleted successfully.` }] };
  } catch (error) {
    return errorResult(`deleting rule group ${params.id}`, error);
  }
}

export async function handleRuleGroupsRules(
  client: FireflyClient,
  params: RuleGroupsRulesParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.page) q.page = String(params.page);
    const response = await client.get<RulesListResponse>(`/rule-groups/${params.id}/rules`, q);
    const rules = response.data;
    const pagination = response.meta?.pagination;

    if (rules.length === 0) {
      return { content: [{ type: "text", text: `No rules found in group ${params.id}.` }] };
    }

    const header = pagination
      ? `Found ${pagination.total} rule(s) in group ${params.id} (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${rules.length} rule(s) in group ${params.id}:`;

    const lines = [header, ""];
    rules.forEach((r, i) =>
      lines.push(`${i + 1}. [ID: ${r.id}] ${r.attributes.title} (active: ${r.attributes.active ?? false})`)
    );
    lines.push(paginationFooter(pagination));
    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`listing rules for group ${params.id}`, error);
  }
}

export async function handleRuleGroupsTest(
  client: FireflyClient,
  params: RuleGroupsTestParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<TransactionsTestResponse>(
      `/rule-groups/${params.id}/test`,
      buildTestTriggerQuery(params)
    );
    const transactions = response.data;
    if (transactions.length === 0) {
      return {
        content: [{ type: "text", text: `Rule group ${params.id} test: no matching transactions found.` }],
      };
    }
    const lines = [`Rule group ${params.id} test: ${transactions.length} transaction(s) would be affected:`, ""];
    transactions.forEach((tx, i) => {
      const first = tx.attributes.transactions?.[0];
      lines.push(`${i + 1}. [ID: ${tx.id}] ${first?.date ?? "—"} — ${first?.description ?? "—"}`);
    });
    return { content: [{ type: "text", text: lines.join("\n") }] };
  } catch (error) {
    return errorResult(`testing rule group ${params.id}`, error);
  }
}

export async function handleRuleGroupsTrigger(
  client: FireflyClient,
  params: RuleGroupsTriggerParams
): Promise<CallToolResult> {
  try {
    await client.post(`/rule-groups/${params.id}/trigger`, {}, buildTestTriggerQuery(params));
    return {
      content: [{ type: "text", text: `Rule group ${params.id} triggered successfully.` }],
    };
  } catch (error) {
    return errorResult(`triggering rule group ${params.id}`, error);
  }
}

// ─── Rule Handlers ────────────────────────────────────────────────────────────

export async function handleRulesList(
  client: FireflyClient,
  params: RulesListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.page) q.page = String(params.page);
    const response = await client.get<RulesListResponse>("/rules", q);
    const rules = response.data;
    const pagination = response.meta?.pagination;

    if (rules.length === 0) return { content: [{ type: "text", text: "No rules found." }] };

    const header = pagination
      ? `Found ${pagination.total} rule(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${rules.length} rule(s):`;

    const lines = [header, ""];
    rules.forEach((r, i) =>
      lines.push(
        `${i + 1}. [ID: ${r.id}] ${r.attributes.title} | trigger: ${r.attributes.trigger ?? "—"} | active: ${r.attributes.active ?? false}`
      )
    );
    lines.push(paginationFooter(pagination));
    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing rules", error);
  }
}

export async function handleRulesGet(
  client: FireflyClient,
  params: RulesGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<RuleResponse>(`/rules/${params.id}`);
    return { content: [{ type: "text", text: formatRule(response.data) }] };
  } catch (error) {
    return errorResult(`getting rule ${params.id}`, error);
  }
}

export async function handleRulesCreate(
  client: FireflyClient,
  params: RulesCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<RuleResponse>("/rules", params);
    return {
      content: [
        { type: "text", text: `Rule created successfully.\n\n${formatRule(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult("creating rule", error);
  }
}

export async function handleRulesUpdate(
  client: FireflyClient,
  params: RulesUpdateParams
): Promise<CallToolResult> {
  try {
    const { id, ...body } = params;
    const response = await client.put<RuleResponse>(`/rules/${id}`, body);
    return {
      content: [
        { type: "text", text: `Rule updated successfully.\n\n${formatRule(response.data)}` },
      ],
    };
  } catch (error) {
    return errorResult(`updating rule ${params.id}`, error);
  }
}

export async function handleRulesDelete(
  client: FireflyClient,
  params: RulesDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/rules/${params.id}`);
    return { content: [{ type: "text", text: `Rule ${params.id} deleted successfully.` }] };
  } catch (error) {
    return errorResult(`deleting rule ${params.id}`, error);
  }
}

export async function handleRulesTest(
  client: FireflyClient,
  params: RulesTestParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<TransactionsTestResponse>(
      `/rules/${params.id}/test`,
      buildTestTriggerQuery(params)
    );
    const transactions = response.data;
    if (transactions.length === 0) {
      return {
        content: [{ type: "text", text: `Rule ${params.id} test: no matching transactions found.` }],
      };
    }
    const lines = [`Rule ${params.id} test: ${transactions.length} transaction(s) would be affected:`, ""];
    transactions.forEach((tx, i) => {
      const first = tx.attributes.transactions?.[0];
      lines.push(`${i + 1}. [ID: ${tx.id}] ${first?.date ?? "—"} — ${first?.description ?? "—"}`);
    });
    return { content: [{ type: "text", text: lines.join("\n") }] };
  } catch (error) {
    return errorResult(`testing rule ${params.id}`, error);
  }
}

export async function handleRulesTrigger(
  client: FireflyClient,
  params: RulesTriggerParams
): Promise<CallToolResult> {
  try {
    await client.post(`/rules/${params.id}/trigger`, {}, buildTestTriggerQuery(params));
    return { content: [{ type: "text", text: `Rule ${params.id} triggered successfully.` }] };
  } catch (error) {
    return errorResult(`triggering rule ${params.id}`, error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const ruleGroupsListAnnotations = { title: "List Rule Groups", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
export const ruleGroupsGetAnnotations = { title: "Get Rule Group", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
export const ruleGroupsCreateAnnotations = { title: "Create Rule Group", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
export const ruleGroupsUpdateAnnotations = { title: "Update Rule Group", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true };
export const ruleGroupsDeleteAnnotations = { title: "Delete Rule Group", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true };
export const ruleGroupsRulesAnnotations = { title: "List Rules in Group", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
export const ruleGroupsTestAnnotations = { title: "Test Rule Group", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
export const ruleGroupsTriggerAnnotations = { title: "Trigger Rule Group", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
export const rulesListAnnotations = { title: "List Rules", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
export const rulesGetAnnotations = { title: "Get Rule", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
export const rulesCreateAnnotations = { title: "Create Rule", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
export const rulesUpdateAnnotations = { title: "Update Rule", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true };
export const rulesDeleteAnnotations = { title: "Delete Rule", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true };
export const rulesTestAnnotations = { title: "Test Rule", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
export const rulesTriggerAnnotations = { title: "Trigger Rule", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };

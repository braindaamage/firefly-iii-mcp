import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { errorResult } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

const baseQuery = {
  query: z.string().describe("Partial name/text to search for (can be empty string for all)"),
};

export const AutocompleteAccountsSchema = z.object({
  ...baseQuery,
  type: z
    .enum(["asset", "expense", "revenue", "liability", "cash"])
    .optional()
    .describe("Filter by account type"),
});

export const AutocompleteCategoriesSchema = z.object({ ...baseQuery });
export const AutocompleteTagsSchema = z.object({ ...baseQuery });
export const AutocompleteBudgetsSchema = z.object({ ...baseQuery });
export const AutocompleteBillsSchema = z.object({ ...baseQuery });
export const AutocompleteCurrenciesSchema = z.object({ ...baseQuery });
export const AutocompletePiggyBanksSchema = z.object({ ...baseQuery });
export const AutocompleteRulesSchema = z.object({ ...baseQuery });
export const AutocompleteDescriptionsSchema = z.object({ ...baseQuery });

export type AutocompleteAccountsParams = z.infer<typeof AutocompleteAccountsSchema>;
export type AutocompleteCategoriesParams = z.infer<typeof AutocompleteCategoriesSchema>;
export type AutocompleteTagsParams = z.infer<typeof AutocompleteTagsSchema>;
export type AutocompleteBudgetsParams = z.infer<typeof AutocompleteBudgetsSchema>;
export type AutocompleteBillsParams = z.infer<typeof AutocompleteBillsSchema>;
export type AutocompleteCurrenciesParams = z.infer<typeof AutocompleteCurrenciesSchema>;
export type AutocompletePiggyBanksParams = z.infer<typeof AutocompletePiggyBanksSchema>;
export type AutocompleteRulesParams = z.infer<typeof AutocompleteRulesSchema>;
export type AutocompleteDescriptionsParams = z.infer<typeof AutocompleteDescriptionsSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface AutocompleteItem {
  id?: string;
  name?: string;
  title?: string;
  code?: string;
  description?: string;
}

// ─── Shared autocomplete helper ───────────────────────────────────────────────

async function fetchAutocomplete(
  client: FireflyClient,
  endpoint: string,
  query: string,
  extraParams?: Record<string, string>
): Promise<CallToolResult> {
  const q: Record<string, string> = { query, ...extraParams };
  const items = await client.get<AutocompleteItem[]>(endpoint, q);

  if (!Array.isArray(items) || items.length === 0) {
    return { content: [{ type: "text", text: "No results found." }] };
  }

  const lines = items.map((item, i) => {
    const label = item.name ?? item.title ?? item.code ?? item.description ?? "(unnamed)";
    const id = item.id ? `[ID: ${item.id}] ` : "";
    return `${i + 1}. ${id}${label}`;
  });

  return { content: [{ type: "text", text: lines.join("\n") }] };
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleAutocompleteAccounts(
  client: FireflyClient,
  params: AutocompleteAccountsParams
): Promise<CallToolResult> {
  try {
    const extra: Record<string, string> = {};
    if (params.type) extra.type = params.type;
    return await fetchAutocomplete(client, "/autocomplete/accounts", params.query, extra);
  } catch (error) {
    return errorResult("autocomplete accounts", error);
  }
}

export async function handleAutocompleteCategories(
  client: FireflyClient,
  params: AutocompleteCategoriesParams
): Promise<CallToolResult> {
  try {
    return await fetchAutocomplete(client, "/autocomplete/categories", params.query);
  } catch (error) {
    return errorResult("autocomplete categories", error);
  }
}

export async function handleAutocompleteTags(
  client: FireflyClient,
  params: AutocompleteTagsParams
): Promise<CallToolResult> {
  try {
    return await fetchAutocomplete(client, "/autocomplete/tags", params.query);
  } catch (error) {
    return errorResult("autocomplete tags", error);
  }
}

export async function handleAutocompleteBudgets(
  client: FireflyClient,
  params: AutocompleteBudgetsParams
): Promise<CallToolResult> {
  try {
    return await fetchAutocomplete(client, "/autocomplete/budgets", params.query);
  } catch (error) {
    return errorResult("autocomplete budgets", error);
  }
}

export async function handleAutocompleteBills(
  client: FireflyClient,
  params: AutocompleteBillsParams
): Promise<CallToolResult> {
  try {
    return await fetchAutocomplete(client, "/autocomplete/bills", params.query);
  } catch (error) {
    return errorResult("autocomplete bills", error);
  }
}

export async function handleAutocompleteCurrencies(
  client: FireflyClient,
  params: AutocompleteCurrenciesParams
): Promise<CallToolResult> {
  try {
    return await fetchAutocomplete(client, "/autocomplete/currencies", params.query);
  } catch (error) {
    return errorResult("autocomplete currencies", error);
  }
}

export async function handleAutocompletePiggyBanks(
  client: FireflyClient,
  params: AutocompletePiggyBanksParams
): Promise<CallToolResult> {
  try {
    return await fetchAutocomplete(client, "/autocomplete/piggy-banks", params.query);
  } catch (error) {
    return errorResult("autocomplete piggy banks", error);
  }
}

export async function handleAutocompleteRules(
  client: FireflyClient,
  params: AutocompleteRulesParams
): Promise<CallToolResult> {
  try {
    return await fetchAutocomplete(client, "/autocomplete/rules", params.query);
  } catch (error) {
    return errorResult("autocomplete rules", error);
  }
}

export async function handleAutocompleteDescriptions(
  client: FireflyClient,
  params: AutocompleteDescriptionsParams
): Promise<CallToolResult> {
  try {
    return await fetchAutocomplete(client, "/autocomplete/transactions", params.query);
  } catch (error) {
    return errorResult("autocomplete descriptions", error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

const readOnlyAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const autocompleteAccountsAnnotations = { title: "Autocomplete Accounts", ...readOnlyAnnotations };
export const autocompleteCategoriesAnnotations = { title: "Autocomplete Categories", ...readOnlyAnnotations };
export const autocompleteTagsAnnotations = { title: "Autocomplete Tags", ...readOnlyAnnotations };
export const autocompleteBudgetsAnnotations = { title: "Autocomplete Budgets", ...readOnlyAnnotations };
export const autocompleteBillsAnnotations = { title: "Autocomplete Bills", ...readOnlyAnnotations };
export const autocompleteCurrenciesAnnotations = { title: "Autocomplete Currencies", ...readOnlyAnnotations };
export const autocompletePiggyBanksAnnotations = { title: "Autocomplete Piggy Banks", ...readOnlyAnnotations };
export const autocompleteRulesAnnotations = { title: "Autocomplete Rules", ...readOnlyAnnotations };
export const autocompleteDescriptionsAnnotations = { title: "Autocomplete Transaction Descriptions", ...readOnlyAnnotations };

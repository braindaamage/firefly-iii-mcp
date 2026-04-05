import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { paginationFooter, errorResult } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const CurrenciesListSchema = z.object({
  page: z.number().int().positive().optional().describe("Page number"),
});

export const CurrenciesGetSchema = z.object({
  code: z.string().min(1).describe("Currency code (e.g. EUR, USD)"),
});

export const CurrenciesCreateSchema = z.object({
  code: z.string().min(1).describe("Currency code (e.g. EUR, USD, BTC)"),
  name: z.string().min(1).describe("Currency name"),
  symbol: z.string().min(1).describe("Currency symbol (e.g. €, $)"),
  decimal_places: z.number().int().min(0).max(18).describe("Number of decimal places"),
  enabled: z.boolean().optional().describe("Whether currency is enabled"),
});

export const CurrenciesUpdateSchema = z.object({
  code: z.string().min(1).describe("Currency code"),
  name: z.string().optional().describe("Currency name"),
  symbol: z.string().optional().describe("Currency symbol"),
  decimal_places: z.number().int().min(0).max(18).optional().describe("Number of decimal places"),
  enabled: z.boolean().optional().describe("Whether currency is enabled"),
});

export const CurrenciesDeleteSchema = z.object({
  code: z.string().min(1).describe("Currency code"),
});

export const CurrenciesEnableSchema = z.object({
  code: z.string().min(1).describe("Currency code to enable"),
});

export const CurrenciesDisableSchema = z.object({
  code: z.string().min(1).describe("Currency code to disable"),
});

export const CurrenciesSetPrimarySchema = z.object({
  code: z.string().min(1).describe("Currency code to set as primary/default"),
});

export const CurrenciesGetPrimarySchema = z.object({});

export const ExchangeRatesListSchema = z.object({
  page: z.number().int().positive().optional().describe("Page number"),
});

export const ExchangeRatesGetSchema = z.object({
  from: z.string().min(1).describe("Source currency code (e.g. EUR)"),
  to: z.string().min(1).describe("Target currency code (e.g. USD)"),
  date: z.string().optional().describe("Exchange rate date (YYYY-MM-DD, defaults to today)"),
});

export const ExchangeRatesCreateSchema = z.object({
  from: z.string().min(1).describe("Source currency code"),
  to: z.string().min(1).describe("Target currency code"),
  rate: z.number().positive().describe("Exchange rate (1 unit of 'from' = rate units of 'to')"),
  date: z.string().describe("Date for this rate (YYYY-MM-DD)"),
});

export type CurrenciesListParams = z.infer<typeof CurrenciesListSchema>;
export type CurrenciesGetParams = z.infer<typeof CurrenciesGetSchema>;
export type CurrenciesCreateParams = z.infer<typeof CurrenciesCreateSchema>;
export type CurrenciesUpdateParams = z.infer<typeof CurrenciesUpdateSchema>;
export type CurrenciesDeleteParams = z.infer<typeof CurrenciesDeleteSchema>;
export type CurrenciesEnableParams = z.infer<typeof CurrenciesEnableSchema>;
export type CurrenciesDisableParams = z.infer<typeof CurrenciesDisableSchema>;
export type CurrenciesSetPrimaryParams = z.infer<typeof CurrenciesSetPrimarySchema>;
export type CurrenciesGetPrimaryParams = z.infer<typeof CurrenciesGetPrimarySchema>;
export type ExchangeRatesListParams = z.infer<typeof ExchangeRatesListSchema>;
export type ExchangeRatesGetParams = z.infer<typeof ExchangeRatesGetSchema>;
export type ExchangeRatesCreateParams = z.infer<typeof ExchangeRatesCreateSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface CurrencyAttributes {
  code: string;
  name: string;
  symbol: string;
  decimal_places?: number;
  enabled?: boolean;
  default?: boolean;
}

interface CurrencyData {
  id: string;
  attributes: CurrencyAttributes;
}

interface CurrenciesListResponse {
  data: CurrencyData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface CurrencyResponse {
  data: CurrencyData;
}

interface ExchangeRateAttributes {
  from?: string;
  to?: string;
  from_currency_code?: string;
  to_currency_code?: string;
  rate?: number | string;
  date?: string;
}

interface ExchangeRateData {
  id?: string;
  attributes: ExchangeRateAttributes;
}

interface ExchangeRatesListResponse {
  data: ExchangeRateData[];
  meta?: { pagination?: { total: number; current_page: number; total_pages: number } };
}

interface ExchangeRateResponse {
  data: ExchangeRateData;
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatCurrency(currency: CurrencyData): string {
  const a = currency.attributes;
  const lines = [
    `**ID:** ${currency.id}`,
    `**Code:** ${a.code}`,
    `**Name:** ${a.name}`,
    `**Symbol:** ${a.symbol}`,
    `**Decimal Places:** ${a.decimal_places ?? 2}`,
    `**Enabled:** ${a.enabled ?? false}`,
    `**Default:** ${a.default ?? false}`,
  ];
  return lines.join("\n");
}

function formatExchangeRate(rate: ExchangeRateData): string {
  const a = rate.attributes;
  const fromCode = a.from_currency_code ?? a.from ?? "—";
  const toCode = a.to_currency_code ?? a.to ?? "—";
  const lines = [
    `**From:** ${fromCode}`,
    `**To:** ${toCode}`,
    `**Rate:** ${a.rate ?? "—"}`,
    `**Date:** ${a.date ?? "—"}`,
  ];
  return lines.join("\n");
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleCurrenciesList(
  client: FireflyClient,
  params: CurrenciesListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.page) q.page = String(params.page);

    const response = await client.get<CurrenciesListResponse>("/currencies", q);
    const currencies = response.data;
    const pagination = response.meta?.pagination;

    if (currencies.length === 0) {
      return { content: [{ type: "text", text: "No currencies found." }] };
    }

    const header = pagination
      ? `Found ${pagination.total} currency/currencies (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${currencies.length} currency/currencies:`;

    const lines = [header, ""];
    currencies.forEach((c, i) => {
      const a = c.attributes;
      const flags = [a.enabled ? "enabled" : "disabled", a.default ? "default" : ""].filter(Boolean).join(", ");
      lines.push(`${i + 1}. [ID: ${c.id}] ${a.code} — ${a.name} (${a.symbol}) [${flags}]`);
    });
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing currencies", error);
  }
}

export async function handleCurrenciesGet(
  client: FireflyClient,
  params: CurrenciesGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<CurrencyResponse>(
      `/currencies/${encodeURIComponent(params.code)}`
    );
    return { content: [{ type: "text", text: formatCurrency(response.data) }] };
  } catch (error) {
    return errorResult(`getting currency ${params.code}`, error);
  }
}

export async function handleCurrenciesCreate(
  client: FireflyClient,
  params: CurrenciesCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<CurrencyResponse>("/currencies", params);
    return {
      content: [
        {
          type: "text",
          text: `Currency created successfully.\n\n${formatCurrency(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult("creating currency", error);
  }
}

export async function handleCurrenciesUpdate(
  client: FireflyClient,
  params: CurrenciesUpdateParams
): Promise<CallToolResult> {
  try {
    const { code, ...body } = params;
    const response = await client.put<CurrencyResponse>(
      `/currencies/${encodeURIComponent(code)}`,
      body
    );
    return {
      content: [
        {
          type: "text",
          text: `Currency updated successfully.\n\n${formatCurrency(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`updating currency ${params.code}`, error);
  }
}

export async function handleCurrenciesDelete(
  client: FireflyClient,
  params: CurrenciesDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/currencies/${encodeURIComponent(params.code)}`);
    return {
      content: [{ type: "text", text: `Currency ${params.code} deleted successfully.` }],
    };
  } catch (error) {
    return errorResult(`deleting currency ${params.code}`, error);
  }
}

export async function handleCurrenciesEnable(
  client: FireflyClient,
  params: CurrenciesEnableParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<CurrencyResponse>(
      `/currencies/${encodeURIComponent(params.code)}/enable`,
      {}
    );
    return {
      content: [
        {
          type: "text",
          text: `Currency ${params.code} enabled successfully.\n\n${formatCurrency(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`enabling currency ${params.code}`, error);
  }
}

export async function handleCurrenciesDisable(
  client: FireflyClient,
  params: CurrenciesDisableParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<CurrencyResponse>(
      `/currencies/${encodeURIComponent(params.code)}/disable`,
      {}
    );
    return {
      content: [
        {
          type: "text",
          text: `Currency ${params.code} disabled successfully.\n\n${formatCurrency(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`disabling currency ${params.code}`, error);
  }
}

export async function handleCurrenciesSetPrimary(
  client: FireflyClient,
  params: CurrenciesSetPrimaryParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<CurrencyResponse>(
      `/currencies/${encodeURIComponent(params.code)}/primary`,
      {}
    );
    return {
      content: [
        {
          type: "text",
          text: `Currency ${params.code} set as primary/default.\n\n${formatCurrency(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`setting currency ${params.code} as primary`, error);
  }
}

export async function handleCurrenciesGetPrimary(
  client: FireflyClient,
  _params: CurrenciesGetPrimaryParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<CurrencyResponse>("/currencies/primary");
    return { content: [{ type: "text", text: formatCurrency(response.data) }] };
  } catch (error) {
    return errorResult("getting primary currency", error);
  }
}

export async function handleExchangeRatesList(
  client: FireflyClient,
  params: ExchangeRatesListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.page) q.page = String(params.page);

    const response = await client.get<ExchangeRatesListResponse>("/exchange-rates", q);
    const rates = response.data;
    const pagination = response.meta?.pagination;

    if (rates.length === 0) {
      return { content: [{ type: "text", text: "No exchange rates found." }] };
    }

    const header = pagination
      ? `Found ${pagination.total} exchange rate(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${rates.length} exchange rate(s):`;

    const lines = [header, ""];
    rates.forEach((r, i) => {
      const a = r.attributes;
      lines.push(`${i + 1}. ${a.from ?? "—"} → ${a.to ?? "—"}: ${a.rate ?? "—"} (${a.date ?? "—"})`);
    });
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing exchange rates", error);
  }
}

export async function handleExchangeRatesGet(
  client: FireflyClient,
  params: ExchangeRatesGetParams
): Promise<CallToolResult> {
  try {
    const path = `/exchange-rates/${encodeURIComponent(params.from)}/${encodeURIComponent(params.to)}`;
    const q: Record<string, string> = {};
    if (params.date) q.date = params.date;

    // v6 returns an array for this endpoint
    const response = await client.get<ExchangeRatesListResponse>(path, q);
    const rate = Array.isArray(response.data) ? response.data[0] : response.data as unknown as ExchangeRateData;
    if (!rate) {
      return { content: [{ type: "text", text: `No exchange rate found for ${params.from}→${params.to}.` }] };
    }
    return { content: [{ type: "text", text: formatExchangeRate(rate) }] };
  } catch (error) {
    return errorResult(`getting exchange rate ${params.from}→${params.to}`, error);
  }
}

export async function handleExchangeRatesCreate(
  client: FireflyClient,
  params: ExchangeRatesCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<ExchangeRateResponse>("/exchange-rates", params);
    return {
      content: [
        {
          type: "text",
          text: `Exchange rate created successfully.\n\n${formatExchangeRate(response.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult("creating exchange rate", error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const currenciesListAnnotations = {
  title: "List Currencies",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const currenciesGetAnnotations = {
  title: "Get Currency",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const currenciesCreateAnnotations = {
  title: "Create Currency",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const currenciesUpdateAnnotations = {
  title: "Update Currency",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const currenciesDeleteAnnotations = {
  title: "Delete Currency",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};
export const currenciesEnableAnnotations = {
  title: "Enable Currency",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const currenciesDisableAnnotations = {
  title: "Disable Currency",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const currenciesSetPrimaryAnnotations = {
  title: "Set Primary Currency",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const currenciesGetPrimaryAnnotations = {
  title: "Get Primary Currency",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const exchangeRatesListAnnotations = {
  title: "List Exchange Rates",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const exchangeRatesGetAnnotations = {
  title: "Get Exchange Rate",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const exchangeRatesCreateAnnotations = {
  title: "Create Exchange Rate",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

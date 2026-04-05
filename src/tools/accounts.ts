import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const AccountsListSchema = z.object({
  type: z
    .enum(["asset", "expense", "revenue", "liability", "cash"])
    .optional()
    .describe("Filter accounts by type"),
  page: z.number().int().positive().optional().describe("Page number"),
});

export const AccountsGetSchema = z.object({
  id: z.string().min(1).describe("Account ID"),
});

export const AccountsCreateSchema = z.object({
  name: z.string().min(1).describe("Account name"),
  type: z
    .enum(["asset", "expense", "revenue", "liability", "cash"])
    .describe("Account type"),
  iban: z.string().optional().describe("IBAN"),
  bic: z.string().optional().describe("BIC/SWIFT code"),
  account_number: z.string().optional().describe("Account number"),
  opening_balance: z.string().optional().describe("Opening balance amount"),
  opening_balance_date: z.string().optional().describe("Opening balance date (YYYY-MM-DD)"),
  virtual_balance: z.string().optional().describe("Virtual balance"),
  currency_code: z.string().optional().describe("Currency code (e.g. EUR, USD)"),
  active: z.boolean().optional().describe("Whether the account is active"),
  order: z.number().int().optional().describe("Display order"),
  include_net_worth: z.boolean().optional().describe("Include in net worth calculation"),
  account_role: z
    .enum(["defaultAsset", "sharedAsset", "savingAsset", "ccAsset", "cashWalletAsset"])
    .optional()
    .describe("Account role (for asset accounts)"),
  credit_card_type: z.string().optional().describe("Credit card type"),
  monthly_payment_date: z.string().optional().describe("Monthly payment date"),
  liability_type: z
    .enum(["loan", "debt", "mortgage"])
    .optional()
    .describe("Liability type (for liability accounts)"),
  liability_direction: z
    .enum(["credit", "debit"])
    .optional()
    .describe("Liability direction"),
  interest: z.string().optional().describe("Interest rate"),
  interest_period: z.string().optional().describe("Interest period"),
  notes: z.string().optional().describe("Notes"),
});

export const AccountsUpdateSchema = z.object({
  id: z.string().min(1).describe("Account ID"),
  name: z.string().min(1).optional().describe("Account name"),
  iban: z.string().optional().describe("IBAN"),
  bic: z.string().optional().describe("BIC/SWIFT code"),
  account_number: z.string().optional().describe("Account number"),
  opening_balance: z.string().optional().describe("Opening balance amount"),
  opening_balance_date: z.string().optional().describe("Opening balance date (YYYY-MM-DD)"),
  virtual_balance: z.string().optional().describe("Virtual balance"),
  currency_code: z.string().optional().describe("Currency code (e.g. EUR, USD)"),
  active: z.boolean().optional().describe("Whether the account is active"),
  order: z.number().int().optional().describe("Display order"),
  include_net_worth: z.boolean().optional().describe("Include in net worth calculation"),
  account_role: z
    .enum(["defaultAsset", "sharedAsset", "savingAsset", "ccAsset", "cashWalletAsset"])
    .optional()
    .describe("Account role (for asset accounts)"),
  notes: z.string().optional().describe("Notes"),
});

export const AccountsDeleteSchema = z.object({
  id: z.string().min(1).describe("Account ID to delete"),
});

export const AccountsTransactionsSchema = z.object({
  id: z.string().min(1).describe("Account ID"),
  start: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  end: z.string().optional().describe("End date (YYYY-MM-DD)"),
  type: z
    .enum(["withdrawal", "deposit", "transfer", "reconciliation"])
    .optional()
    .describe("Filter by transaction type"),
  page: z.number().int().positive().optional().describe("Page number"),
});

// ─── Types ────────────────────────────────────────────────────────────────────

export type AccountsListParams = z.infer<typeof AccountsListSchema>;
export type AccountsGetParams = z.infer<typeof AccountsGetSchema>;
export type AccountsCreateParams = z.infer<typeof AccountsCreateSchema>;
export type AccountsUpdateParams = z.infer<typeof AccountsUpdateSchema>;
export type AccountsDeleteParams = z.infer<typeof AccountsDeleteSchema>;
export type AccountsTransactionsParams = z.infer<typeof AccountsTransactionsSchema>;

interface AccountAttributes {
  name: string;
  type: string;
  currency_code?: string;
  currency_symbol?: string;
  current_balance?: string;
  iban?: string | null;
  active?: boolean;
  account_role?: string | null;
  notes?: string | null;
}

interface AccountData {
  id: string;
  attributes: AccountAttributes;
}

interface AccountsListResponse {
  data: AccountData[];
  meta?: {
    pagination?: {
      total: number;
      count: number;
      per_page: number;
      current_page: number;
      total_pages: number;
    };
  };
}

interface AccountResponse {
  data: AccountData;
}

interface TransactionAttributes {
  type?: string;
  date?: string;
  amount?: string;
  description?: string;
  currency_code?: string;
  currency_symbol?: string;
  source_name?: string;
  destination_name?: string;
}

interface TransactionGroupAttributes {
  group_title?: string | null;
  transactions?: TransactionAttributes[];
}

interface TransactionData {
  id: string;
  attributes: TransactionGroupAttributes;
}

interface TransactionsListResponse {
  data: TransactionData[];
  meta?: {
    pagination?: {
      total: number;
      count: number;
      per_page: number;
      current_page: number;
      total_pages: number;
    };
  };
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatAccount(acc: AccountData): string {
  const a = acc.attributes;
  const currency = a.currency_symbol ?? a.currency_code ?? "";
  const balance = a.current_balance ?? "0.00";
  const lines = [
    `**ID:** ${acc.id}`,
    `**Name:** ${a.name}`,
    `**Type:** ${a.type}`,
    `**Currency:** ${a.currency_code ?? "—"}`,
    `**Balance:** ${currency} ${balance}`,
  ];
  if (a.iban) lines.push(`**IBAN:** ${a.iban}`);
  if (a.account_role) lines.push(`**Role:** ${a.account_role}`);
  if (a.notes) lines.push(`**Notes:** ${a.notes}`);
  return lines.join("\n");
}

function formatTransactionSummary(tx: TransactionData, index: number): string {
  const splits = tx.attributes.transactions ?? [];
  const first = splits[0];
  if (!first) return `${index}. [ID: ${tx.id}] (no data)`;
  const currency = first.currency_symbol ?? first.currency_code ?? "";
  const splitInfo = splits.length > 1 ? ` (${splits.length} splits)` : "";
  return `${index}. [ID: ${tx.id}] ${first.date} — ${first.description} — ${currency} ${first.amount}${splitInfo}`;
}

function paginationFooter(
  pagination: { current_page: number; total_pages: number } | undefined
): string {
  if (!pagination || pagination.current_page >= pagination.total_pages) return "";
  return `\nUse page=${pagination.current_page + 1} to see more.`;
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleAccountsList(
  client: FireflyClient,
  params: AccountsListParams
): Promise<CallToolResult> {
  try {
    const queryParams: Record<string, string> = {};
    if (params.type) queryParams.type = params.type;
    if (params.page) queryParams.page = String(params.page);

    const response = await client.get<AccountsListResponse>("/accounts", queryParams);
    const accounts = response.data;
    const pagination = response.meta?.pagination;

    if (accounts.length === 0) {
      const typeMsg = params.type ? ` of type "${params.type}"` : "";
      return { content: [{ type: "text", text: `No accounts found${typeMsg}.` }] };
    }

    const header = pagination
      ? `Found ${pagination.total} account(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${accounts.length} account(s):`;

    const lines = [header, ""];
    for (let i = 0; i < accounts.length; i++) {
      const acc = accounts[i];
      const { name, type, currency_symbol, currency_code, current_balance } = acc.attributes;
      const currency = currency_symbol ?? currency_code ?? "";
      lines.push(`${i + 1}. [ID: ${acc.id}] ${name} (${type}) - ${currency} ${current_balance ?? "0.00"}`);
    }
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult("listing accounts", error);
  }
}

export async function handleAccountsGet(
  client: FireflyClient,
  params: AccountsGetParams
): Promise<CallToolResult> {
  try {
    const response = await client.get<AccountResponse>(`/accounts/${params.id}`);
    return { content: [{ type: "text", text: formatAccount(response.data) }] };
  } catch (error) {
    return errorResult(`getting account ${params.id}`, error);
  }
}

export async function handleAccountsCreate(
  client: FireflyClient,
  params: AccountsCreateParams
): Promise<CallToolResult> {
  try {
    const response = await client.post<AccountResponse>("/accounts", params);
    const acc = response.data;
    return {
      content: [
        {
          type: "text",
          text: `Account created successfully.\n\n${formatAccount(acc)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult("creating account", error);
  }
}

export async function handleAccountsUpdate(
  client: FireflyClient,
  params: AccountsUpdateParams
): Promise<CallToolResult> {
  try {
    const { id, ...body } = params;
    const response = await client.put<AccountResponse>(`/accounts/${id}`, body);
    const acc = response.data;
    return {
      content: [
        {
          type: "text",
          text: `Account updated successfully.\n\n${formatAccount(acc)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult(`updating account ${params.id}`, error);
  }
}

export async function handleAccountsDelete(
  client: FireflyClient,
  params: AccountsDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/accounts/${params.id}`);
    return {
      content: [{ type: "text", text: `Account ${params.id} deleted successfully.` }],
    };
  } catch (error) {
    return errorResult(`deleting account ${params.id}`, error);
  }
}

export async function handleAccountsTransactions(
  client: FireflyClient,
  params: AccountsTransactionsParams
): Promise<CallToolResult> {
  try {
    const queryParams: Record<string, string> = {};
    if (params.start) queryParams.start = params.start;
    if (params.end) queryParams.end = params.end;
    if (params.type) queryParams.type = params.type;
    if (params.page) queryParams.page = String(params.page);

    const response = await client.get<TransactionsListResponse>(
      `/accounts/${params.id}/transactions`,
      queryParams
    );
    const transactions = response.data;
    const pagination = response.meta?.pagination;

    if (transactions.length === 0) {
      return {
        content: [{ type: "text", text: `No transactions found for account ${params.id}.` }],
      };
    }

    const header = pagination
      ? `Found ${pagination.total} transaction(s) for account ${params.id} (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${transactions.length} transaction(s) for account ${params.id}:`;

    const lines = [header, ""];
    transactions.forEach((tx, i) => lines.push(formatTransactionSummary(tx, i + 1)));
    lines.push(paginationFooter(pagination));

    return { content: [{ type: "text", text: lines.join("\n").trim() }] };
  } catch (error) {
    return errorResult(`listing transactions for account ${params.id}`, error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const accountsListToolAnnotations = {
  title: "List Accounts",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const accountsGetToolAnnotations = {
  title: "Get Account",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const accountsCreateToolAnnotations = {
  title: "Create Account",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

export const accountsUpdateToolAnnotations = {
  title: "Update Account",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const accountsDeleteToolAnnotations = {
  title: "Delete Account",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};

export const accountsTransactionsToolAnnotations = {
  title: "List Account Transactions",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

// ─── Shared error helper ──────────────────────────────────────────────────────

function errorResult(action: string, error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text", text: `Error ${action}: ${message}` }],
    isError: true,
  };
}

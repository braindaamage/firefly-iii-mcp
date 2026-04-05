import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";

const AccountsListSchema = z.object({
  type: z
    .enum(["asset", "expense", "revenue", "liability", "cash", "liabilities"])
    .optional()
    .describe("Filter accounts by type"),
  page: z.number().int().positive().optional().describe("Page number"),
});

type AccountsListParams = z.infer<typeof AccountsListSchema>;

interface AccountAttributes {
  name: string;
  type: string;
  currency_code?: string;
  currency_symbol?: string;
  current_balance?: string;
  iban?: string;
  active?: boolean;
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
      return {
        content: [{ type: "text", text: `No accounts found${typeMsg}.` }],
      };
    }

    const lines: string[] = [];
    const pageInfo = pagination
      ? `Found ${pagination.total} account(s) (page ${pagination.current_page} of ${pagination.total_pages}):`
      : `Found ${accounts.length} account(s):`;
    lines.push(pageInfo);
    lines.push("");

    for (let i = 0; i < accounts.length; i++) {
      const acc = accounts[i];
      const { name, type, currency_code, currency_symbol, current_balance } = acc.attributes;
      const currency = currency_symbol ?? currency_code ?? "";
      const balance = current_balance ?? "0.00";
      lines.push(
        `${i + 1}. [ID: ${acc.id}] ${name} (${type}) - ${currency} ${balance}`
      );
    }

    if (pagination && pagination.current_page < pagination.total_pages) {
      lines.push("");
      lines.push(
        `Use page=${pagination.current_page + 1} to see more accounts.`
      );
    }

    return {
      content: [{ type: "text", text: lines.join("\n") }],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text", text: `Error listing accounts: ${message}` }],
      isError: true,
    };
  }
}

export const accountsListTool = {
  name: "accounts_list",
  description:
    "List accounts from Firefly III. Optionally filter by account type (asset, expense, revenue, liability, cash).",
  inputSchema: {
    type: "object" as const,
    properties: {
      type: {
        type: "string",
        enum: ["asset", "expense", "revenue", "liability", "cash", "liabilities"],
        description: "Filter by account type",
      },
      page: {
        type: "number",
        description: "Page number for pagination (default: 1)",
      },
    },
  },
  annotations: {
    title: "List Accounts",
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  },
};

export { AccountsListSchema };

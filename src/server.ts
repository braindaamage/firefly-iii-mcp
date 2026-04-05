import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { FireflyClient } from "./client/firefly-client.js";
import type { AppConfig } from "./config.js";

import {
  AccountsListSchema,
  AccountsGetSchema,
  AccountsCreateSchema,
  AccountsUpdateSchema,
  AccountsDeleteSchema,
  AccountsTransactionsSchema,
  handleAccountsList,
  handleAccountsGet,
  handleAccountsCreate,
  handleAccountsUpdate,
  handleAccountsDelete,
  handleAccountsTransactions,
  accountsListToolAnnotations,
  accountsGetToolAnnotations,
  accountsCreateToolAnnotations,
  accountsUpdateToolAnnotations,
  accountsDeleteToolAnnotations,
  accountsTransactionsToolAnnotations,
} from "./tools/accounts.js";

import {
  TransactionsListSchema,
  TransactionsGetSchema,
  TransactionsCreateSchema,
  TransactionsUpdateSchema,
  TransactionsDeleteSchema,
  TransactionJournalsGetSchema,
  TransactionJournalsDeleteSchema,
  handleTransactionsList,
  handleTransactionsGet,
  handleTransactionsCreate,
  handleTransactionsUpdate,
  handleTransactionsDelete,
  handleTransactionJournalsGet,
  handleTransactionJournalsDelete,
  transactionsListToolAnnotations,
  transactionsGetToolAnnotations,
  transactionsCreateToolAnnotations,
  transactionsUpdateToolAnnotations,
  transactionsDeleteToolAnnotations,
  transactionJournalsGetToolAnnotations,
  transactionJournalsDeleteToolAnnotations,
} from "./tools/transactions.js";

export function createMcpServer(config: AppConfig): McpServer {
  const client = new FireflyClient(config.FIREFLY_BASE_URL, config.FIREFLY_API_TOKEN, {
    timeout: config.FIREFLY_API_TIMEOUT,
    maxPageFetch: config.MAX_PAGE_FETCH,
  });

  const server = new McpServer({
    name: "firefly-iii-mcp",
    version: "0.2.0",
  });

  // ─── Accounts ───────────────────────────────────────────────────────────────

  server.tool(
    "accounts_list",
    "List accounts from Firefly III. Optionally filter by account type (asset, expense, revenue, liability, cash).",
    AccountsListSchema.shape,
    accountsListToolAnnotations,
    async (params) => handleAccountsList(client, params)
  );

  server.tool(
    "accounts_get",
    "Get a single account by ID.",
    AccountsGetSchema.shape,
    accountsGetToolAnnotations,
    async (params) => handleAccountsGet(client, params)
  );

  server.tool(
    "accounts_create",
    "Create a new account in Firefly III (asset, expense, revenue, liability, or cash).",
    AccountsCreateSchema.shape,
    accountsCreateToolAnnotations,
    async (params) => handleAccountsCreate(client, params)
  );

  server.tool(
    "accounts_update",
    "Update an existing account by ID.",
    AccountsUpdateSchema.shape,
    accountsUpdateToolAnnotations,
    async (params) => handleAccountsUpdate(client, params)
  );

  server.tool(
    "accounts_delete",
    "Delete an account by ID. This is irreversible.",
    AccountsDeleteSchema.shape,
    accountsDeleteToolAnnotations,
    async (params) => handleAccountsDelete(client, params)
  );

  server.tool(
    "accounts_transactions",
    "List transactions for a specific account. Supports date range and type filters.",
    AccountsTransactionsSchema.shape,
    accountsTransactionsToolAnnotations,
    async (params) => handleAccountsTransactions(client, params)
  );

  // ─── Transactions ────────────────────────────────────────────────────────────

  server.tool(
    "transactions_list",
    "List transactions from Firefly III. Supports date range, type, and page filters.",
    TransactionsListSchema.shape,
    transactionsListToolAnnotations,
    async (params) => handleTransactionsList(client, params)
  );

  server.tool(
    "transactions_get",
    "Get a transaction group by ID, including all splits.",
    TransactionsGetSchema.shape,
    transactionsGetToolAnnotations,
    async (params) => handleTransactionsGet(client, params)
  );

  server.tool(
    "transactions_create",
    "Create a transaction. Pass a single split for a simple transaction, or multiple splits for a split transaction. Supports multi-currency via foreign_amount and foreign_currency_code.",
    TransactionsCreateSchema.shape,
    transactionsCreateToolAnnotations,
    async (params) => handleTransactionsCreate(client, params)
  );

  server.tool(
    "transactions_update",
    "Update a transaction group. Include transaction_journal_id in each split to update existing splits. Omitting a split removes it; omitting transaction_journal_id creates a new split.",
    TransactionsUpdateSchema.shape,
    transactionsUpdateToolAnnotations,
    async (params) => handleTransactionsUpdate(client, params)
  );

  server.tool(
    "transactions_delete",
    "Delete an entire transaction group (all splits). This is irreversible.",
    TransactionsDeleteSchema.shape,
    transactionsDeleteToolAnnotations,
    async (params) => handleTransactionsDelete(client, params)
  );

  server.tool(
    "transaction_journals_get",
    "Get a single transaction journal (individual split) by its journal ID.",
    TransactionJournalsGetSchema.shape,
    transactionJournalsGetToolAnnotations,
    async (params) => handleTransactionJournalsGet(client, params)
  );

  server.tool(
    "transaction_journals_delete",
    "Delete a single transaction journal (split) by its journal ID.",
    TransactionJournalsDeleteSchema.shape,
    transactionJournalsDeleteToolAnnotations,
    async (params) => handleTransactionJournalsDelete(client, params)
  );

  return server;
}

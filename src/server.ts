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

import {
  CategoriesListSchema, CategoriesGetSchema, CategoriesCreateSchema,
  CategoriesUpdateSchema, CategoriesDeleteSchema, CategoriesTransactionsSchema,
  handleCategoriesList, handleCategoriesGet, handleCategoriesCreate,
  handleCategoriesUpdate, handleCategoriesDelete, handleCategoriesTransactions,
  categoriesListAnnotations, categoriesGetAnnotations, categoriesCreateAnnotations,
  categoriesUpdateAnnotations, categoriesDeleteAnnotations, categoriesTransactionsAnnotations,
} from "./tools/categories.js";

import {
  TagsListSchema, TagsGetSchema, TagsCreateSchema,
  TagsUpdateSchema, TagsDeleteSchema, TagsTransactionsSchema,
  handleTagsList, handleTagsGet, handleTagsCreate,
  handleTagsUpdate, handleTagsDelete, handleTagsTransactions,
  tagsListAnnotations, tagsGetAnnotations, tagsCreateAnnotations,
  tagsUpdateAnnotations, tagsDeleteAnnotations, tagsTransactionsAnnotations,
} from "./tools/tags.js";

import {
  RulesListSchema, RulesGetSchema, RulesCreateSchema, RulesUpdateSchema,
  RulesDeleteSchema, RulesTestSchema, RulesTriggerSchema,
  RuleGroupsListSchema, RuleGroupsGetSchema, RuleGroupsCreateSchema,
  RuleGroupsUpdateSchema, RuleGroupsDeleteSchema, RuleGroupsRulesSchema,
  RuleGroupsTestSchema, RuleGroupsTriggerSchema,
  handleRulesList, handleRulesGet, handleRulesCreate, handleRulesUpdate,
  handleRulesDelete, handleRulesTest, handleRulesTrigger,
  handleRuleGroupsList, handleRuleGroupsGet, handleRuleGroupsCreate,
  handleRuleGroupsUpdate, handleRuleGroupsDelete, handleRuleGroupsRules,
  handleRuleGroupsTest, handleRuleGroupsTrigger,
  rulesListAnnotations, rulesGetAnnotations, rulesCreateAnnotations,
  rulesUpdateAnnotations, rulesDeleteAnnotations, rulesTestAnnotations, rulesTriggerAnnotations,
  ruleGroupsListAnnotations, ruleGroupsGetAnnotations, ruleGroupsCreateAnnotations,
  ruleGroupsUpdateAnnotations, ruleGroupsDeleteAnnotations, ruleGroupsRulesAnnotations,
  ruleGroupsTestAnnotations, ruleGroupsTriggerAnnotations,
} from "./tools/rules.js";

export function createMcpServer(config: AppConfig): McpServer {
  const client = new FireflyClient(config.FIREFLY_BASE_URL, config.FIREFLY_API_TOKEN, {
    timeout: config.FIREFLY_API_TIMEOUT,
    maxPageFetch: config.MAX_PAGE_FETCH,
  });

  const server = new McpServer({
    name: "firefly-iii-mcp",
    version: "0.3.0",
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

  // ─── Categories ─────────────────────────────────────────────────────────────

  server.tool("categories_list", "List all categories.", CategoriesListSchema.shape, categoriesListAnnotations, async (p) => handleCategoriesList(client, p));
  server.tool("categories_get", "Get a category by ID.", CategoriesGetSchema.shape, categoriesGetAnnotations, async (p) => handleCategoriesGet(client, p));
  server.tool("categories_create", "Create a new category.", CategoriesCreateSchema.shape, categoriesCreateAnnotations, async (p) => handleCategoriesCreate(client, p));
  server.tool("categories_update", "Update an existing category by ID.", CategoriesUpdateSchema.shape, categoriesUpdateAnnotations, async (p) => handleCategoriesUpdate(client, p));
  server.tool("categories_delete", "Delete a category by ID. This is irreversible.", CategoriesDeleteSchema.shape, categoriesDeleteAnnotations, async (p) => handleCategoriesDelete(client, p));
  server.tool("categories_transactions", "List transactions for a category. Supports date range and type filters.", CategoriesTransactionsSchema.shape, categoriesTransactionsAnnotations, async (p) => handleCategoriesTransactions(client, p));

  // ─── Tags ────────────────────────────────────────────────────────────────────

  server.tool("tags_list", "List all tags.", TagsListSchema.shape, tagsListAnnotations, async (p) => handleTagsList(client, p));
  server.tool("tags_get", "Get a tag by name.", TagsGetSchema.shape, tagsGetAnnotations, async (p) => handleTagsGet(client, p));
  server.tool("tags_create", "Create a new tag. Optionally include date, description, and GPS coordinates.", TagsCreateSchema.shape, tagsCreateAnnotations, async (p) => handleTagsCreate(client, p));
  server.tool("tags_update", "Update an existing tag by name.", TagsUpdateSchema.shape, tagsUpdateAnnotations, async (p) => handleTagsUpdate(client, p));
  server.tool("tags_delete", "Delete a tag by name. This is irreversible.", TagsDeleteSchema.shape, tagsDeleteAnnotations, async (p) => handleTagsDelete(client, p));
  server.tool("tags_transactions", "List transactions for a tag. Supports date range and type filters.", TagsTransactionsSchema.shape, tagsTransactionsAnnotations, async (p) => handleTagsTransactions(client, p));

  // ─── Rule Groups ─────────────────────────────────────────────────────────────

  server.tool("rule_groups_list", "List all rule groups.", RuleGroupsListSchema.shape, ruleGroupsListAnnotations, async (p) => handleRuleGroupsList(client, p));
  server.tool("rule_groups_get", "Get a rule group by ID.", RuleGroupsGetSchema.shape, ruleGroupsGetAnnotations, async (p) => handleRuleGroupsGet(client, p));
  server.tool("rule_groups_create", "Create a new rule group.", RuleGroupsCreateSchema.shape, ruleGroupsCreateAnnotations, async (p) => handleRuleGroupsCreate(client, p));
  server.tool("rule_groups_update", "Update a rule group by ID.", RuleGroupsUpdateSchema.shape, ruleGroupsUpdateAnnotations, async (p) => handleRuleGroupsUpdate(client, p));
  server.tool("rule_groups_delete", "Delete a rule group by ID. This is irreversible.", RuleGroupsDeleteSchema.shape, ruleGroupsDeleteAnnotations, async (p) => handleRuleGroupsDelete(client, p));
  server.tool("rule_groups_rules", "List all rules within a rule group.", RuleGroupsRulesSchema.shape, ruleGroupsRulesAnnotations, async (p) => handleRuleGroupsRules(client, p));
  server.tool("rule_groups_test", "Test all rules in a group against existing transactions (dry run — no changes made).", RuleGroupsTestSchema.shape, ruleGroupsTestAnnotations, async (p) => handleRuleGroupsTest(client, p));
  server.tool("rule_groups_trigger", "Execute all rules in a group against existing transactions.", RuleGroupsTriggerSchema.shape, ruleGroupsTriggerAnnotations, async (p) => handleRuleGroupsTrigger(client, p));

  // ─── Rules ───────────────────────────────────────────────────────────────────

  server.tool("rules_list", "List all rules.", RulesListSchema.shape, rulesListAnnotations, async (p) => handleRulesList(client, p));
  server.tool("rules_get", "Get a rule by ID, including all triggers and actions.", RulesGetSchema.shape, rulesGetAnnotations, async (p) => handleRulesGet(client, p));
  server.tool("rules_create", "Create a rule with triggers and actions. Trigger types: description_contains, amount_more, amount_less, date_is, category_is, etc. Action types: set_category, add_tag, set_budget, etc.", RulesCreateSchema.shape, rulesCreateAnnotations, async (p) => handleRulesCreate(client, p));
  server.tool("rules_update", "Update a rule by ID.", RulesUpdateSchema.shape, rulesUpdateAnnotations, async (p) => handleRulesUpdate(client, p));
  server.tool("rules_delete", "Delete a rule by ID. This is irreversible.", RulesDeleteSchema.shape, rulesDeleteAnnotations, async (p) => handleRulesDelete(client, p));
  server.tool("rules_test", "Test a rule against existing transactions (dry run — no changes made).", RulesTestSchema.shape, rulesTestAnnotations, async (p) => handleRulesTest(client, p));
  server.tool("rules_trigger", "Execute a rule against existing transactions.", RulesTriggerSchema.shape, rulesTriggerAnnotations, async (p) => handleRulesTrigger(client, p));

  return server;
}

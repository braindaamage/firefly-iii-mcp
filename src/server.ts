import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ToolCallback } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ZodRawShapeCompat } from "@modelcontextprotocol/sdk/server/zod-compat.js";
import { FireflyClient } from "./client/firefly-client.js";
import type { AppConfig } from "./config.js";
import { logger } from "./logger.js";
import { parseProfile, isToolEnabled, buildProfileSummary } from "./tool-profiles.js";

function withToolLogging<Args extends ZodRawShapeCompat>(
  toolName: string,
  handler: ToolCallback<Args>
): ToolCallback<Args> {
  return (async (...args: unknown[]) => {
    const start = Date.now();
    logger.debug(`Tool "${toolName}" invoked`);
    try {
      const result = await (handler as (...a: unknown[]) => Promise<unknown>)(...args);
      logger.info(`Tool "${toolName}" completed in ${Date.now() - start}ms`);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error(`Tool "${toolName}" failed after ${Date.now() - start}ms: ${message}`);
      throw error;
    }
  }) as unknown as ToolCallback<Args>;
}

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

import {
  BudgetsListSchema, BudgetsGetSchema, BudgetsCreateSchema, BudgetsUpdateSchema,
  BudgetsDeleteSchema, BudgetsTransactionsSchema,
  BudgetLimitsListSchema, BudgetLimitsCreateSchema, BudgetLimitsUpdateSchema, BudgetLimitsDeleteSchema,
  handleBudgetsList, handleBudgetsGet, handleBudgetsCreate, handleBudgetsUpdate,
  handleBudgetsDelete, handleBudgetsTransactions,
  handleBudgetLimitsList, handleBudgetLimitsCreate, handleBudgetLimitsUpdate, handleBudgetLimitsDelete,
  budgetsListAnnotations, budgetsGetAnnotations, budgetsCreateAnnotations, budgetsUpdateAnnotations,
  budgetsDeleteAnnotations, budgetsTransactionsAnnotations,
  budgetLimitsListAnnotations, budgetLimitsCreateAnnotations, budgetLimitsUpdateAnnotations, budgetLimitsDeleteAnnotations,
} from "./tools/budgets.js";

import {
  PiggyBanksListSchema, PiggyBanksGetSchema, PiggyBanksCreateSchema, PiggyBanksUpdateSchema,
  PiggyBanksDeleteSchema, PiggyBanksEventsSchema,
  handlePiggyBanksList, handlePiggyBanksGet, handlePiggyBanksCreate, handlePiggyBanksUpdate,
  handlePiggyBanksDelete, handlePiggyBanksEvents,
  piggyBanksListAnnotations, piggyBanksGetAnnotations, piggyBanksCreateAnnotations,
  piggyBanksUpdateAnnotations, piggyBanksDeleteAnnotations, piggyBanksEventsAnnotations,
} from "./tools/piggy-banks.js";

import {
  BillsListSchema, BillsGetSchema, BillsCreateSchema, BillsUpdateSchema,
  BillsDeleteSchema, BillsTransactionsSchema, BillsRulesSchema,
  handleBillsList, handleBillsGet, handleBillsCreate, handleBillsUpdate,
  handleBillsDelete, handleBillsTransactions, handleBillsRules,
  billsListAnnotations, billsGetAnnotations, billsCreateAnnotations, billsUpdateAnnotations,
  billsDeleteAnnotations, billsTransactionsAnnotations, billsRulesAnnotations,
} from "./tools/bills.js";

import {
  RecurrencesListSchema, RecurrencesGetSchema, RecurrencesCreateSchema, RecurrencesUpdateSchema,
  RecurrencesDeleteSchema, RecurrencesTriggerSchema,
  handleRecurrencesList, handleRecurrencesGet, handleRecurrencesCreate, handleRecurrencesUpdate,
  handleRecurrencesDelete, handleRecurrencesTrigger,
  recurrencesListAnnotations, recurrencesGetAnnotations, recurrencesCreateAnnotations,
  recurrencesUpdateAnnotations, recurrencesDeleteAnnotations, recurrencesTriggerAnnotations,
} from "./tools/recurrences.js";

import {
  CurrenciesListSchema, CurrenciesGetSchema, CurrenciesCreateSchema, CurrenciesUpdateSchema,
  CurrenciesDeleteSchema, CurrenciesEnableSchema, CurrenciesDisableSchema,
  CurrenciesSetPrimarySchema, CurrenciesGetPrimarySchema,
  ExchangeRatesListSchema, ExchangeRatesGetSchema, ExchangeRatesCreateSchema,
  handleCurrenciesList, handleCurrenciesGet, handleCurrenciesCreate, handleCurrenciesUpdate,
  handleCurrenciesDelete, handleCurrenciesEnable, handleCurrenciesDisable,
  handleCurrenciesSetPrimary, handleCurrenciesGetPrimary,
  handleExchangeRatesList, handleExchangeRatesGet, handleExchangeRatesCreate,
  currenciesListAnnotations, currenciesGetAnnotations, currenciesCreateAnnotations,
  currenciesUpdateAnnotations, currenciesDeleteAnnotations, currenciesEnableAnnotations,
  currenciesDisableAnnotations, currenciesSetPrimaryAnnotations, currenciesGetPrimaryAnnotations,
  exchangeRatesListAnnotations, exchangeRatesGetAnnotations, exchangeRatesCreateAnnotations,
} from "./tools/currencies.js";

import {
  SearchTransactionsSchema, SearchAccountsSchema,
  handleSearchTransactions, handleSearchAccounts,
  searchTransactionsAnnotations, searchAccountsAnnotations,
} from "./tools/search.js";

import {
  AutocompleteAccountsSchema, AutocompleteCategoriesSchema, AutocompleteTagsSchema,
  AutocompleteBudgetsSchema, AutocompleteBillsSchema, AutocompleteCurrenciesSchema,
  AutocompletePiggyBanksSchema, AutocompleteRulesSchema, AutocompleteDescriptionsSchema,
  handleAutocompleteAccounts, handleAutocompleteCategories, handleAutocompleteTags,
  handleAutocompleteBudgets, handleAutocompleteBills, handleAutocompleteCurrencies,
  handleAutocompletePiggyBanks, handleAutocompleteRules, handleAutocompleteDescriptions,
  autocompleteAccountsAnnotations, autocompleteCategoriesAnnotations, autocompleteTagsAnnotations,
  autocompleteBudgetsAnnotations, autocompleteBillsAnnotations, autocompleteCurrenciesAnnotations,
  autocompletePiggyBanksAnnotations, autocompleteRulesAnnotations, autocompleteDescriptionsAnnotations,
} from "./tools/autocomplete.js";

import {
  ReportsSummarySchema, ReportsExpenseByCategorySchema, ReportsExpenseByBudgetSchema,
  ReportsExpenseByAccountSchema, ReportsExpenseByTagSchema, ReportsExpenseByBillSchema,
  ReportsExpenseTotalSchema, ReportsIncomeByCategorySchema, ReportsIncomeByAccountSchema,
  ReportsIncomeByTagSchema, ReportsIncomeTotalSchema, ReportsTransferTotalSchema,
  ChartsAccountOverviewSchema, ChartsBudgetOverviewSchema, ChartsCategoryOverviewSchema,
  handleReportsSummary, handleReportsExpenseByCategory, handleReportsExpenseByBudget,
  handleReportsExpenseByAccount, handleReportsExpenseByTag, handleReportsExpenseByBill,
  handleReportsExpenseTotal, handleReportsIncomeByCategory, handleReportsIncomeByAccount,
  handleReportsIncomeByTag, handleReportsIncomeTotal, handleReportsTransferTotal,
  handleChartsAccountOverview, handleChartsBudgetOverview, handleChartsCategoryOverview,
  reportsSummaryAnnotations, reportsExpenseByCategoryAnnotations, reportsExpenseByBudgetAnnotations,
  reportsExpenseByAccountAnnotations, reportsExpenseByTagAnnotations, reportsExpenseByBillAnnotations,
  reportsExpenseTotalAnnotations, reportsIncomeByCategoryAnnotations, reportsIncomeByAccountAnnotations,
  reportsIncomeByTagAnnotations, reportsIncomeTotalAnnotations, reportsTransferTotalAnnotations,
  chartsAccountOverviewAnnotations, chartsBudgetOverviewAnnotations, chartsCategoryOverviewAnnotations,
} from "./tools/reports.js";

import {
  AttachmentsListSchema, AttachmentsGetSchema, AttachmentsCreateSchema,
  AttachmentsUpdateSchema, AttachmentsDeleteSchema, AttachmentsUploadSchema, AttachmentsDownloadSchema,
  handleAttachmentsList, handleAttachmentsGet, handleAttachmentsCreate,
  handleAttachmentsUpdate, handleAttachmentsDelete, handleAttachmentsUpload, handleAttachmentsDownload,
  attachmentsListAnnotations, attachmentsGetAnnotations, attachmentsCreateAnnotations,
  attachmentsUpdateAnnotations, attachmentsDeleteAnnotations, attachmentsUploadAnnotations, attachmentsDownloadAnnotations,
} from "./tools/attachments.js";

import {
  ProjectionGetSchema, ProjectionItemsListSchema, ProjectionItemsUpsertSchema,
  ProjectionItemsReplaceSeriesSchema, ProjectionItemsMarkPaidSchema, ProjectionItemsDeleteSchema,
  ProjectionItemsExportSchema, ProjectionConfigUpdateSchema,
  ProjectionScenariosListSchema, ProjectionScenarioCreateSchema, ProjectionScenarioRenameSchema,
  ProjectionScenarioDeleteSchema, ProjectionScenarioDiffSchema,
  handleProjectionScenariosList, handleProjectionScenarioCreate, handleProjectionScenarioRename,
  handleProjectionScenarioDelete, handleProjectionScenarioDiff,
  projectionScenariosListAnnotations, projectionScenarioCreateAnnotations, projectionScenarioRenameAnnotations,
  projectionScenarioDeleteAnnotations, projectionScenarioDiffAnnotations,
  handleProjectionGet, handleProjectionItemsList, handleProjectionItemsUpsert,
  handleProjectionItemsReplaceSeries, handleProjectionItemsMarkPaid, handleProjectionItemsDelete,
  handleProjectionItemsExport, handleProjectionConfigUpdate, fetchWithTimeout,
  projectionGetAnnotations, projectionItemsListAnnotations, projectionItemsUpsertAnnotations,
  projectionItemsReplaceSeriesAnnotations, projectionItemsMarkPaidAnnotations,
  projectionItemsDeleteAnnotations, projectionItemsExportAnnotations, projectionConfigUpdateAnnotations,
  ProjectionAnnotationsListSchema, ProjectionNoteSetSchema, ProjectionReminderUpsertSchema,
  ProjectionReminderDismissSchema, ProjectionReminderDeleteSchema,
  handleProjectionAnnotationsList, handleProjectionNoteSet, handleProjectionReminderUpsert,
  handleProjectionReminderDismiss, handleProjectionReminderDelete,
  projectionAnnotationsListAnnotations, projectionNoteSetAnnotations, projectionReminderUpsertAnnotations,
  projectionReminderDismissAnnotations, projectionReminderDeleteAnnotations,
} from "./tools/projection.js";

export function createMcpServer(config: AppConfig): McpServer {
  const client = new FireflyClient(config.FIREFLY_BASE_URL, config.FIREFLY_API_TOKEN, {
    timeout: config.FIREFLY_API_TIMEOUT,
    maxPageFetch: config.MAX_PAGE_FETCH,
  });

  // The engine's fetch gets the same timeout as the main client (a signal already present wins).
  const projectionFetch = fetchWithTimeout(config.FIREFLY_API_TIMEOUT);
  const projectionCtx = { baseUrl: config.FIREFLY_BASE_URL, token: config.FIREFLY_API_TOKEN, fetch: projectionFetch };

  const server = new McpServer({
    name: "firefly-iii-mcp",
    version: "1.0.0",
  });

  const profileEnv = process.env.FIREFLY_TOOL_PROFILE ?? "default";
  const accessMap = parseProfile(profileEnv);
  let registeredCount = 0;

  function registerTool<Args extends ZodRawShapeCompat>(
    name: string,
    description: string,
    schema: Args,
    annotations: object,
    handler: ToolCallback<Args>
  ): void {
    if (isToolEnabled(name, accessMap)) {
      server.tool(name, description, schema, annotations, handler);
      registeredCount++;
    }
  }

  // ─── Accounts ───────────────────────────────────────────────────────────────

  registerTool(
    "accounts_list",
    "List accounts from Firefly III. Optionally filter by account type (asset, expense, revenue, liability, cash).",
    AccountsListSchema.shape,
    accountsListToolAnnotations,
    withToolLogging("accounts_list", async (params) => handleAccountsList(client, params))
  );

  registerTool(
    "accounts_get",
    "Get a single account by ID.",
    AccountsGetSchema.shape,
    accountsGetToolAnnotations,
    withToolLogging("accounts_get", async (params) => handleAccountsGet(client, params))
  );

  registerTool(
    "accounts_create",
    "Create a new account in Firefly III (asset, expense, revenue, liability, or cash).",
    AccountsCreateSchema.shape,
    accountsCreateToolAnnotations,
    withToolLogging("accounts_create", async (params) => handleAccountsCreate(client, params))
  );

  registerTool(
    "accounts_update",
    "Update an existing account by ID.",
    AccountsUpdateSchema.shape,
    accountsUpdateToolAnnotations,
    withToolLogging("accounts_update", async (params) => handleAccountsUpdate(client, params))
  );

  registerTool(
    "accounts_delete",
    "Delete an account by ID. This is irreversible.",
    AccountsDeleteSchema.shape,
    accountsDeleteToolAnnotations,
    withToolLogging("accounts_delete", async (params) => handleAccountsDelete(client, params))
  );

  registerTool(
    "accounts_transactions",
    "List transactions for a specific account. Supports date range and type filters.",
    AccountsTransactionsSchema.shape,
    accountsTransactionsToolAnnotations,
    withToolLogging("accounts_transactions", async (params) => handleAccountsTransactions(client, params))
  );

  // ─── Transactions ────────────────────────────────────────────────────────────

  registerTool(
    "transactions_list",
    "List transactions from Firefly III. Supports date range, type, and page filters.",
    TransactionsListSchema.shape,
    transactionsListToolAnnotations,
    withToolLogging("transactions_list", async (params) => handleTransactionsList(client, params))
  );

  registerTool(
    "transactions_get",
    "Get a transaction group by ID, including all splits.",
    TransactionsGetSchema.shape,
    transactionsGetToolAnnotations,
    withToolLogging("transactions_get", async (params) => handleTransactionsGet(client, params))
  );

  registerTool(
    "transactions_create",
    "Create a transaction. Pass a single split for a simple transaction, or multiple splits for a split transaction. Supports multi-currency via foreign_amount and foreign_currency_code.",
    TransactionsCreateSchema.shape,
    transactionsCreateToolAnnotations,
    withToolLogging("transactions_create", async (params) => handleTransactionsCreate(client, params))
  );

  registerTool(
    "transactions_update",
    "Update a transaction group. Include transaction_journal_id in each split to update existing splits. Omitting a split removes it; omitting transaction_journal_id creates a new split.",
    TransactionsUpdateSchema.shape,
    transactionsUpdateToolAnnotations,
    withToolLogging("transactions_update", async (params) => handleTransactionsUpdate(client, params))
  );

  registerTool(
    "transactions_delete",
    "Delete an entire transaction group (all splits). This is irreversible.",
    TransactionsDeleteSchema.shape,
    transactionsDeleteToolAnnotations,
    withToolLogging("transactions_delete", async (params) => handleTransactionsDelete(client, params))
  );

  registerTool(
    "transaction_journals_get",
    "Get a single transaction journal (individual split) by its journal ID.",
    TransactionJournalsGetSchema.shape,
    transactionJournalsGetToolAnnotations,
    withToolLogging("transaction_journals_get", async (params) => handleTransactionJournalsGet(client, params))
  );

  registerTool(
    "transaction_journals_delete",
    "Delete a single transaction journal (split) by its journal ID.",
    TransactionJournalsDeleteSchema.shape,
    transactionJournalsDeleteToolAnnotations,
    withToolLogging("transaction_journals_delete", async (params) => handleTransactionJournalsDelete(client, params))
  );

  // ─── Categories ─────────────────────────────────────────────────────────────

  registerTool("categories_list", "List all categories.", CategoriesListSchema.shape, categoriesListAnnotations, withToolLogging("categories_list", async (p) => handleCategoriesList(client, p)));
  registerTool("categories_get", "Get a category by ID.", CategoriesGetSchema.shape, categoriesGetAnnotations, withToolLogging("categories_get", async (p) => handleCategoriesGet(client, p)));
  registerTool("categories_create", "Create a new category.", CategoriesCreateSchema.shape, categoriesCreateAnnotations, withToolLogging("categories_create", async (p) => handleCategoriesCreate(client, p)));
  registerTool("categories_update", "Update an existing category by ID.", CategoriesUpdateSchema.shape, categoriesUpdateAnnotations, withToolLogging("categories_update", async (p) => handleCategoriesUpdate(client, p)));
  registerTool("categories_delete", "Delete a category by ID. This is irreversible.", CategoriesDeleteSchema.shape, categoriesDeleteAnnotations, withToolLogging("categories_delete", async (p) => handleCategoriesDelete(client, p)));
  registerTool("categories_transactions", "List transactions for a category. Supports date range and type filters.", CategoriesTransactionsSchema.shape, categoriesTransactionsAnnotations, withToolLogging("categories_transactions", async (p) => handleCategoriesTransactions(client, p)));

  // ─── Tags ────────────────────────────────────────────────────────────────────

  registerTool("tags_list", "List all tags.", TagsListSchema.shape, tagsListAnnotations, withToolLogging("tags_list", async (p) => handleTagsList(client, p)));
  registerTool("tags_get", "Get a tag by name.", TagsGetSchema.shape, tagsGetAnnotations, withToolLogging("tags_get", async (p) => handleTagsGet(client, p)));
  registerTool("tags_create", "Create a new tag. Optionally include date, description, and GPS coordinates.", TagsCreateSchema.shape, tagsCreateAnnotations, withToolLogging("tags_create", async (p) => handleTagsCreate(client, p)));
  registerTool("tags_update", "Update an existing tag by name.", TagsUpdateSchema.shape, tagsUpdateAnnotations, withToolLogging("tags_update", async (p) => handleTagsUpdate(client, p)));
  registerTool("tags_delete", "Delete a tag by name. This is irreversible.", TagsDeleteSchema.shape, tagsDeleteAnnotations, withToolLogging("tags_delete", async (p) => handleTagsDelete(client, p)));
  registerTool("tags_transactions", "List transactions for a tag. Supports date range and type filters.", TagsTransactionsSchema.shape, tagsTransactionsAnnotations, withToolLogging("tags_transactions", async (p) => handleTagsTransactions(client, p)));

  // ─── Rule Groups ─────────────────────────────────────────────────────────────

  registerTool("rule_groups_list", "List all rule groups.", RuleGroupsListSchema.shape, ruleGroupsListAnnotations, withToolLogging("rule_groups_list", async (p) => handleRuleGroupsList(client, p)));
  registerTool("rule_groups_get", "Get a rule group by ID.", RuleGroupsGetSchema.shape, ruleGroupsGetAnnotations, withToolLogging("rule_groups_get", async (p) => handleRuleGroupsGet(client, p)));
  registerTool("rule_groups_create", "Create a new rule group.", RuleGroupsCreateSchema.shape, ruleGroupsCreateAnnotations, withToolLogging("rule_groups_create", async (p) => handleRuleGroupsCreate(client, p)));
  registerTool("rule_groups_update", "Update a rule group by ID.", RuleGroupsUpdateSchema.shape, ruleGroupsUpdateAnnotations, withToolLogging("rule_groups_update", async (p) => handleRuleGroupsUpdate(client, p)));
  registerTool("rule_groups_delete", "Delete a rule group by ID. This is irreversible.", RuleGroupsDeleteSchema.shape, ruleGroupsDeleteAnnotations, withToolLogging("rule_groups_delete", async (p) => handleRuleGroupsDelete(client, p)));
  registerTool("rule_groups_rules", "List all rules within a rule group.", RuleGroupsRulesSchema.shape, ruleGroupsRulesAnnotations, withToolLogging("rule_groups_rules", async (p) => handleRuleGroupsRules(client, p)));
  registerTool("rule_groups_test", "Test all rules in a group against existing transactions (dry run — no changes made).", RuleGroupsTestSchema.shape, ruleGroupsTestAnnotations, withToolLogging("rule_groups_test", async (p) => handleRuleGroupsTest(client, p)));
  registerTool("rule_groups_trigger", "Execute all rules in a group against existing transactions.", RuleGroupsTriggerSchema.shape, ruleGroupsTriggerAnnotations, withToolLogging("rule_groups_trigger", async (p) => handleRuleGroupsTrigger(client, p)));

  // ─── Rules ───────────────────────────────────────────────────────────────────

  registerTool("rules_list", "List all rules.", RulesListSchema.shape, rulesListAnnotations, withToolLogging("rules_list", async (p) => handleRulesList(client, p)));
  registerTool("rules_get", "Get a rule by ID, including all triggers and actions.", RulesGetSchema.shape, rulesGetAnnotations, withToolLogging("rules_get", async (p) => handleRulesGet(client, p)));
  registerTool("rules_create", "Create a rule with triggers and actions. Trigger types: description_contains, amount_more, amount_less, date_is, category_is, etc. Action types: set_category, add_tag, set_budget, etc.", RulesCreateSchema.shape, rulesCreateAnnotations, withToolLogging("rules_create", async (p) => handleRulesCreate(client, p)));
  registerTool("rules_update", "Update a rule by ID.", RulesUpdateSchema.shape, rulesUpdateAnnotations, withToolLogging("rules_update", async (p) => handleRulesUpdate(client, p)));
  registerTool("rules_delete", "Delete a rule by ID. This is irreversible.", RulesDeleteSchema.shape, rulesDeleteAnnotations, withToolLogging("rules_delete", async (p) => handleRulesDelete(client, p)));
  registerTool("rules_test", "Test a rule against existing transactions (dry run — no changes made).", RulesTestSchema.shape, rulesTestAnnotations, withToolLogging("rules_test", async (p) => handleRulesTest(client, p)));
  registerTool("rules_trigger", "Execute a rule against existing transactions.", RulesTriggerSchema.shape, rulesTriggerAnnotations, withToolLogging("rules_trigger", async (p) => handleRulesTrigger(client, p)));

  // ─── Budgets ─────────────────────────────────────────────────────────────────

  registerTool("budgets_list", "List budgets. Supports optional date range and page filters.", BudgetsListSchema.shape, budgetsListAnnotations, withToolLogging("budgets_list", async (p) => handleBudgetsList(client, p)));
  registerTool("budgets_get", "Get a budget by ID.", BudgetsGetSchema.shape, budgetsGetAnnotations, withToolLogging("budgets_get", async (p) => handleBudgetsGet(client, p)));
  registerTool("budgets_create", "Create a new budget. Supports auto-budget types: reset (fixed monthly amount) or rollover (carry over unused funds).", BudgetsCreateSchema.shape, budgetsCreateAnnotations, withToolLogging("budgets_create", async (p) => handleBudgetsCreate(client, p)));
  registerTool("budgets_update", "Update an existing budget by ID.", BudgetsUpdateSchema.shape, budgetsUpdateAnnotations, withToolLogging("budgets_update", async (p) => handleBudgetsUpdate(client, p)));
  registerTool("budgets_delete", "Delete a budget by ID. This is irreversible.", BudgetsDeleteSchema.shape, budgetsDeleteAnnotations, withToolLogging("budgets_delete", async (p) => handleBudgetsDelete(client, p)));
  registerTool("budgets_transactions", "List transactions for a budget. Supports date range and type filters.", BudgetsTransactionsSchema.shape, budgetsTransactionsAnnotations, withToolLogging("budgets_transactions", async (p) => handleBudgetsTransactions(client, p)));
  registerTool("budget_limits_list", "List spending limits for a budget. Supports date range filter.", BudgetLimitsListSchema.shape, budgetLimitsListAnnotations, withToolLogging("budget_limits_list", async (p) => handleBudgetLimitsList(client, p)));
  registerTool("budget_limits_create", "Create a spending limit for a budget within a date range.", BudgetLimitsCreateSchema.shape, budgetLimitsCreateAnnotations, withToolLogging("budget_limits_create", async (p) => handleBudgetLimitsCreate(client, p)));
  registerTool("budget_limits_update", "Update a budget spending limit by ID.", BudgetLimitsUpdateSchema.shape, budgetLimitsUpdateAnnotations, withToolLogging("budget_limits_update", async (p) => handleBudgetLimitsUpdate(client, p)));
  registerTool("budget_limits_delete", "Delete a budget spending limit. This is irreversible.", BudgetLimitsDeleteSchema.shape, budgetLimitsDeleteAnnotations, withToolLogging("budget_limits_delete", async (p) => handleBudgetLimitsDelete(client, p)));

  // ─── Piggy Banks ─────────────────────────────────────────────────────────────

  registerTool("piggy_banks_list", "List all piggy banks (savings goals).", PiggyBanksListSchema.shape, piggyBanksListAnnotations, withToolLogging("piggy_banks_list", async (p) => handlePiggyBanksList(client, p)));
  registerTool("piggy_banks_get", "Get a piggy bank by ID.", PiggyBanksGetSchema.shape, piggyBanksGetAnnotations, withToolLogging("piggy_banks_get", async (p) => handlePiggyBanksGet(client, p)));
  registerTool("piggy_banks_create", "Create a new piggy bank (savings goal) linked to an asset account.", PiggyBanksCreateSchema.shape, piggyBanksCreateAnnotations, withToolLogging("piggy_banks_create", async (p) => handlePiggyBanksCreate(client, p)));
  registerTool("piggy_banks_update", "Update an existing piggy bank by ID.", PiggyBanksUpdateSchema.shape, piggyBanksUpdateAnnotations, withToolLogging("piggy_banks_update", async (p) => handlePiggyBanksUpdate(client, p)));
  registerTool("piggy_banks_delete", "Delete a piggy bank by ID. This is irreversible.", PiggyBanksDeleteSchema.shape, piggyBanksDeleteAnnotations, withToolLogging("piggy_banks_delete", async (p) => handlePiggyBanksDelete(client, p)));
  registerTool("piggy_banks_events", "List transaction events for a piggy bank.", PiggyBanksEventsSchema.shape, piggyBanksEventsAnnotations, withToolLogging("piggy_banks_events", async (p) => handlePiggyBanksEvents(client, p)));

  // ─── Bills ───────────────────────────────────────────────────────────────────

  registerTool("bills_list", "List bills (recurring subscriptions). With start AND end (YYYY-MM-DD) each bill also shows next expected match, expected pay dates and paid dates (with amount and transaction) in that range: use it to find subscriptions not yet paid in a month. Supports page filter.", BillsListSchema.shape, billsListAnnotations, withToolLogging("bills_list", async (p) => handleBillsList(client, p)));
  registerTool("bills_get", "Get a bill by ID. Pass start AND end (YYYY-MM-DD) to include pay dates, paid dates and next expected match for that range.", BillsGetSchema.shape, billsGetAnnotations, withToolLogging("bills_get", async (p) => handleBillsGet(client, p)));
  registerTool("bills_create", "Create a new bill (recurring subscription). repeat_freq: weekly, monthly, quarterly, half-year, yearly. Created active by default. Supports skip, end_date, extension_date (renewal), object_group_title (group) and currency_id (order can only be set with bills_update: Firefly ignores it on create). To auto-link transactions, create a rule with action link_to_bill (value = exact bill name).", BillsCreateSchema.shape, billsCreateAnnotations, withToolLogging("bills_create", async (p) => handleBillsCreate(client, p)));
  registerTool("bills_update", "Update an existing bill by ID (partial update). Supports skip, end_date, extension_date, object_group_title (\"\" removes the group), order, currency_id. end_date/extension_date cannot be cleared via the API, only changed.", BillsUpdateSchema.shape, billsUpdateAnnotations, withToolLogging("bills_update", async (p) => handleBillsUpdate(client, p)));
  registerTool("bills_delete", "Delete a bill by ID. This is irreversible.", BillsDeleteSchema.shape, billsDeleteAnnotations, withToolLogging("bills_delete", async (p) => handleBillsDelete(client, p)));
  registerTool("bills_transactions", "List transactions linked to a bill. Supports date range and type filters.", BillsTransactionsSchema.shape, billsTransactionsAnnotations, withToolLogging("bills_transactions", async (p) => handleBillsTransactions(client, p)));
  registerTool("bills_rules", "List rules associated with a bill.", BillsRulesSchema.shape, billsRulesAnnotations, withToolLogging("bills_rules", async (p) => handleBillsRules(client, p)));

  // ─── Recurrences ─────────────────────────────────────────────────────────────

  registerTool("recurrences_list", "List all recurring transactions.", RecurrencesListSchema.shape, recurrencesListAnnotations, withToolLogging("recurrences_list", async (p) => handleRecurrencesList(client, p)));
  registerTool("recurrences_get", "Get a recurring transaction by ID.", RecurrencesGetSchema.shape, recurrencesGetAnnotations, withToolLogging("recurrences_get", async (p) => handleRecurrencesGet(client, p)));
  registerTool("recurrences_create", "Create a recurring transaction. repetitions[].type: daily, weekly, ndom, monthly, yearly. weekend: 1=ignore, 2=postpone to Monday, 3=move to Friday, 4=skip.", RecurrencesCreateSchema.shape, recurrencesCreateAnnotations, withToolLogging("recurrences_create", async (p) => handleRecurrencesCreate(client, p)));
  registerTool("recurrences_update", "Update a recurring transaction by ID.", RecurrencesUpdateSchema.shape, recurrencesUpdateAnnotations, withToolLogging("recurrences_update", async (p) => handleRecurrencesUpdate(client, p)));
  registerTool("recurrences_delete", "Delete a recurring transaction by ID. This is irreversible.", RecurrencesDeleteSchema.shape, recurrencesDeleteAnnotations, withToolLogging("recurrences_delete", async (p) => handleRecurrencesDelete(client, p)));
  registerTool("recurrences_trigger", "Trigger all pending recurring transactions for today (or a specific date).", RecurrencesTriggerSchema.shape, recurrencesTriggerAnnotations, withToolLogging("recurrences_trigger", async (p) => handleRecurrencesTrigger(client, p)));

  // ─── Currencies ───────────────────────────────────────────────────────────────

  registerTool("currencies_list", "List all currencies.", CurrenciesListSchema.shape, currenciesListAnnotations, withToolLogging("currencies_list", async (p) => handleCurrenciesList(client, p)));
  registerTool("currencies_get", "Get a currency by its code (e.g. EUR, USD).", CurrenciesGetSchema.shape, currenciesGetAnnotations, withToolLogging("currencies_get", async (p) => handleCurrenciesGet(client, p)));
  registerTool("currencies_create", "Create a new currency with code, name, symbol, and decimal places.", CurrenciesCreateSchema.shape, currenciesCreateAnnotations, withToolLogging("currencies_create", async (p) => handleCurrenciesCreate(client, p)));
  registerTool("currencies_update", "Update an existing currency by code.", CurrenciesUpdateSchema.shape, currenciesUpdateAnnotations, withToolLogging("currencies_update", async (p) => handleCurrenciesUpdate(client, p)));
  registerTool("currencies_delete", "Delete a currency by code. This is irreversible.", CurrenciesDeleteSchema.shape, currenciesDeleteAnnotations, withToolLogging("currencies_delete", async (p) => handleCurrenciesDelete(client, p)));
  registerTool("currencies_enable", "Enable a currency (make it available for use).", CurrenciesEnableSchema.shape, currenciesEnableAnnotations, withToolLogging("currencies_enable", async (p) => handleCurrenciesEnable(client, p)));
  registerTool("currencies_disable", "Disable a currency.", CurrenciesDisableSchema.shape, currenciesDisableAnnotations, withToolLogging("currencies_disable", async (p) => handleCurrenciesDisable(client, p)));
  registerTool("currencies_set_primary", "Set a currency as the primary/default currency for this Firefly III instance.", CurrenciesSetPrimarySchema.shape, currenciesSetPrimaryAnnotations, withToolLogging("currencies_set_primary", async (p) => handleCurrenciesSetPrimary(client, p)));
  registerTool("currencies_get_primary", "Get the current primary/default currency.", CurrenciesGetPrimarySchema.shape, currenciesGetPrimaryAnnotations, withToolLogging("currencies_get_primary", async (p) => handleCurrenciesGetPrimary(client, p)));
  registerTool("exchange_rates_list", "List stored exchange rates.", ExchangeRatesListSchema.shape, exchangeRatesListAnnotations, withToolLogging("exchange_rates_list", async (p) => handleExchangeRatesList(client, p)));
  registerTool("exchange_rates_get", "Get the exchange rate between two currencies on a given date.", ExchangeRatesGetSchema.shape, exchangeRatesGetAnnotations, withToolLogging("exchange_rates_get", async (p) => handleExchangeRatesGet(client, p)));
  registerTool("exchange_rates_create", "Store an exchange rate between two currencies.", ExchangeRatesCreateSchema.shape, exchangeRatesCreateAnnotations, withToolLogging("exchange_rates_create", async (p) => handleExchangeRatesCreate(client, p)));

  // ─── Search ───────────────────────────────────────────────────────────────────

  registerTool(
    "search_transactions",
    "Search transactions using a query string. Supports operators: account_is:<name>, source_account_contains:<text>, destination_account_contains:<text>, amount_is:<n>, amount_more:<n>, amount_less:<n>, date_is:<YYYY-MM-DD>, date_before:<YYYY-MM-DD>, date_after:<YYYY-MM-DD>, description_contains:<text>, description_starts:<text>, category_is:<name>, budget_is:<name>, tag_is:<name>, has_any_category:true/false, has_any_budget:true/false, has_any_tag:true/false, has_attachments:true/false. Prefix with - to negate.",
    SearchTransactionsSchema.shape,
    searchTransactionsAnnotations,
    withToolLogging("search_transactions", async (p) => handleSearchTransactions(client, p))
  );
  registerTool("search_accounts", "Search accounts by name. Optionally filter by type (asset, expense, revenue, liability, cash).", SearchAccountsSchema.shape, searchAccountsAnnotations, withToolLogging("search_accounts", async (p) => handleSearchAccounts(client, p)));

  // ─── Autocomplete ─────────────────────────────────────────────────────────────

  registerTool("autocomplete_accounts", "Get account name suggestions for a partial query. Useful for finding account IDs.", AutocompleteAccountsSchema.shape, autocompleteAccountsAnnotations, withToolLogging("autocomplete_accounts", async (p) => handleAutocompleteAccounts(client, p)));
  registerTool("autocomplete_categories", "Get category name suggestions for a partial query.", AutocompleteCategoriesSchema.shape, autocompleteCategoriesAnnotations, withToolLogging("autocomplete_categories", async (p) => handleAutocompleteCategories(client, p)));
  registerTool("autocomplete_tags", "Get tag suggestions for a partial query.", AutocompleteTagsSchema.shape, autocompleteTagsAnnotations, withToolLogging("autocomplete_tags", async (p) => handleAutocompleteTags(client, p)));
  registerTool("autocomplete_budgets", "Get budget name suggestions for a partial query.", AutocompleteBudgetsSchema.shape, autocompleteBudgetsAnnotations, withToolLogging("autocomplete_budgets", async (p) => handleAutocompleteBudgets(client, p)));
  registerTool("autocomplete_bills", "Get bill name suggestions for a partial query.", AutocompleteBillsSchema.shape, autocompleteBillsAnnotations, withToolLogging("autocomplete_bills", async (p) => handleAutocompleteBills(client, p)));
  registerTool("autocomplete_currencies", "Get currency suggestions for a partial query.", AutocompleteCurrenciesSchema.shape, autocompleteCurrenciesAnnotations, withToolLogging("autocomplete_currencies", async (p) => handleAutocompleteCurrencies(client, p)));
  registerTool("autocomplete_piggy_banks", "Get piggy bank name suggestions for a partial query.", AutocompletePiggyBanksSchema.shape, autocompletePiggyBanksAnnotations, withToolLogging("autocomplete_piggy_banks", async (p) => handleAutocompletePiggyBanks(client, p)));
  registerTool("autocomplete_rules", "Get rule name suggestions for a partial query.", AutocompleteRulesSchema.shape, autocompleteRulesAnnotations, withToolLogging("autocomplete_rules", async (p) => handleAutocompleteRules(client, p)));
  registerTool("autocomplete_descriptions", "Get transaction description suggestions for a partial query.", AutocompleteDescriptionsSchema.shape, autocompleteDescriptionsAnnotations, withToolLogging("autocomplete_descriptions", async (p) => handleAutocompleteDescriptions(client, p)));

  // ─── Reports: Summary ─────────────────────────────────────────────────────────

  registerTool("reports_summary", "Get a financial summary for a date range: net worth, balance, income, expenses, bills paid/unpaid.", ReportsSummarySchema.shape, reportsSummaryAnnotations, withToolLogging("reports_summary", async (p) => handleReportsSummary(client, p)));

  // ─── Reports: Expense Insights ────────────────────────────────────────────────

  registerTool("reports_expense_by_category", "Get expenses grouped by category for a date range.", ReportsExpenseByCategorySchema.shape, reportsExpenseByCategoryAnnotations, withToolLogging("reports_expense_by_category", async (p) => handleReportsExpenseByCategory(client, p)));
  registerTool("reports_expense_by_budget", "Get expenses grouped by budget for a date range.", ReportsExpenseByBudgetSchema.shape, reportsExpenseByBudgetAnnotations, withToolLogging("reports_expense_by_budget", async (p) => handleReportsExpenseByBudget(client, p)));
  registerTool("reports_expense_by_account", "Get expenses grouped by expense account for a date range.", ReportsExpenseByAccountSchema.shape, reportsExpenseByAccountAnnotations, withToolLogging("reports_expense_by_account", async (p) => handleReportsExpenseByAccount(client, p)));
  registerTool("reports_expense_by_tag", "Get expenses grouped by tag for a date range.", ReportsExpenseByTagSchema.shape, reportsExpenseByTagAnnotations, withToolLogging("reports_expense_by_tag", async (p) => handleReportsExpenseByTag(client, p)));
  registerTool("reports_expense_by_bill", "Get expenses grouped by bill for a date range.", ReportsExpenseByBillSchema.shape, reportsExpenseByBillAnnotations, withToolLogging("reports_expense_by_bill", async (p) => handleReportsExpenseByBill(client, p)));
  registerTool("reports_expense_total", "Get total expenses for a date range.", ReportsExpenseTotalSchema.shape, reportsExpenseTotalAnnotations, withToolLogging("reports_expense_total", async (p) => handleReportsExpenseTotal(client, p)));

  // ─── Reports: Income Insights ─────────────────────────────────────────────────

  registerTool("reports_income_by_category", "Get income grouped by category for a date range.", ReportsIncomeByCategorySchema.shape, reportsIncomeByCategoryAnnotations, withToolLogging("reports_income_by_category", async (p) => handleReportsIncomeByCategory(client, p)));
  registerTool("reports_income_by_account", "Get income grouped by revenue account for a date range.", ReportsIncomeByAccountSchema.shape, reportsIncomeByAccountAnnotations, withToolLogging("reports_income_by_account", async (p) => handleReportsIncomeByAccount(client, p)));
  registerTool("reports_income_by_tag", "Get income grouped by tag for a date range.", ReportsIncomeByTagSchema.shape, reportsIncomeByTagAnnotations, withToolLogging("reports_income_by_tag", async (p) => handleReportsIncomeByTag(client, p)));
  registerTool("reports_income_total", "Get total income for a date range.", ReportsIncomeTotalSchema.shape, reportsIncomeTotalAnnotations, withToolLogging("reports_income_total", async (p) => handleReportsIncomeTotal(client, p)));
  registerTool("reports_transfer_total", "Get total transfers for a date range.", ReportsTransferTotalSchema.shape, reportsTransferTotalAnnotations, withToolLogging("reports_transfer_total", async (p) => handleReportsTransferTotal(client, p)));

  // ─── Reports: Charts ──────────────────────────────────────────────────────────

  registerTool("charts_account_overview", "Get account balance chart data (time series) for a date range.", ChartsAccountOverviewSchema.shape, chartsAccountOverviewAnnotations, withToolLogging("charts_account_overview", async (p) => handleChartsAccountOverview(client, p)));
  registerTool("charts_budget_overview", "Get budget spending chart data for a date range.", ChartsBudgetOverviewSchema.shape, chartsBudgetOverviewAnnotations, withToolLogging("charts_budget_overview", async (p) => handleChartsBudgetOverview(client, p)));
  registerTool("charts_category_overview", "Get category spending chart data for a date range.", ChartsCategoryOverviewSchema.shape, chartsCategoryOverviewAnnotations, withToolLogging("charts_category_overview", async (p) => handleChartsCategoryOverview(client, p)));

  // ─── Attachments ──────────────────────────────────────────────────────────────

  registerTool("attachments_list", "List all attachments. Optionally specify page.", AttachmentsListSchema.shape, attachmentsListAnnotations, withToolLogging("attachments_list", async (p) => handleAttachmentsList(client, p)));
  registerTool("attachments_get", "Get a single attachment by ID.", AttachmentsGetSchema.shape, attachmentsGetAnnotations, withToolLogging("attachments_get", async (p) => handleAttachmentsGet(client, p)));
  registerTool("attachments_create", "Create attachment metadata (filename, type, and ID of the resource to attach to). Supported types: Account, Bill, Budget, Category, PiggyBank, Tag, TransactionJournal.", AttachmentsCreateSchema.shape, attachmentsCreateAnnotations, withToolLogging("attachments_create", async (p) => handleAttachmentsCreate(client, p)));
  registerTool("attachments_update", "Update attachment metadata (filename, title, notes).", AttachmentsUpdateSchema.shape, attachmentsUpdateAnnotations, withToolLogging("attachments_update", async (p) => handleAttachmentsUpdate(client, p)));
  registerTool("attachments_delete", "Delete an attachment by ID.", AttachmentsDeleteSchema.shape, attachmentsDeleteAnnotations, withToolLogging("attachments_delete", async (p) => handleAttachmentsDelete(client, p)));
  registerTool("attachments_upload", "Upload file content (base64-encoded) to an existing attachment.", AttachmentsUploadSchema.shape, attachmentsUploadAnnotations, withToolLogging("attachments_upload", async (p) => handleAttachmentsUpload(client, p)));
  registerTool("attachments_download", "Download attachment file content, returned as base64-encoded string.", AttachmentsDownloadSchema.shape, attachmentsDownloadAnnotations, withToolLogging("attachments_download", async (p) => handleAttachmentsDownload(client, p)));

  // ─── Projection (cash flow) ───────────────────────────────────────────────────

  registerTool("projection_get", "Compute the monthly cash-flow projection (income, variable spending, subscriptions, planned payments, balance, balance by account with projected card payments, top-ups and scheduled transfer items (single or repeating; marked «programada», or «programada (auto)» when the engine computes the amount; they only move balance between accounts), debts, warnings; plus plan vs real vs pending for the current month; variable spending is grouped by Firefly budget: one row per budget with its plan, real and pending, and its member categories indented below with the real of the current month, noting the rollover when there is one) from Firefly history plus stored projection items. Pass scenario_items (add/replace items, unique ids) and/or scenario_remove_ids (leave stored items out) for a what-if: it is computed but NOTHING is saved. format=markdown (default) or json; detail=full adds per-category/subscription/series tables. `scenario` computes the projection on a saved scenario (name stated at the top; a scenario stores only its differences from its origin, so Base changes show in every scenario). `compare` (scenario ids) adds a comparison of Base and those scenarios: summary, debt payoff months and closing balance per month. Also shows the notes (Notas) and active reminders (Recordatorios, with days left or overdue) of the scope and its chain of origins; see projection_annotations_list.", ProjectionGetSchema.shape, projectionGetAnnotations, withToolLogging("projection_get", async (p) => handleProjectionGet(projectionCtx, p)));
  registerTool("projection_items_list", "List stored projection items (payments, income, scheduled transfers between own accounts (shown as source → destination account ids; a repeating one shows its repetition, schedule, done months and next pending one, and an automatic one «auto: lo que falte/sobre» instead of an amount; not counted in the monthly totals), category overrides (by category or by Firefly budget), bill adjustments) with filters. Returns the current rev: every write tool requires it as expected_rev. Optional `scenario` (saved scenario id, default \"base\"): a scenario stores only its differences from its origin, so changes made in Base (payments marked as paid, new items) show in every scenario. With a scenario, rev is the scenario document rev (use it as expected_rev with the same scenario).", ProjectionItemsListSchema.shape, projectionItemsListAnnotations, withToolLogging("projection_items_list", async (p) => handleProjectionItemsList(projectionCtx, p)));
  registerTool("projection_items_upsert", "Create or replace one projection item (matched by id). Use kind `transfer` for money the user plans to move between two own accounts on a date (e.g. from savings to the checking account): it only moves balance between accounts and does NOT change the total balance, income, outflow or net. Its source and destination must be different, active asset accounts that are not credit cards (card payments: config accounts.cards[].paymentOverrides). A transfer can repeat (`repeat`, as income) with amounts by period (`schedule`), or take an automatic amount (`auto` {mode, keep?}): cover = what the destination is missing to stay ≥ keep until the next occurrence; sweep = what the source can spare while staying ≥ keep; `amount` is then only a reference. Replacing a repeating transfer without paidOccurrences/paidJournals keeps the stored done months. categoryOverride and billAdjustment accept optional `accountId` (account the flow is paid from). categoryOverride takes EITHER `category` OR `budget` (exactly one; both or neither is invalid): use `budget` (the name of a Firefly budget) to overwrite the plan of that budget in Base or in a scenario; a categoryOverride on a category that belongs to a Firefly budget is ignored (warning memberOverrideIgnored), so override the budget instead. categoryOverride also accepts `accountSplits: [{accountId, amount, currency, from?, to?}]`: fixed parts paid from other accounts (balance by account only; the remainder goes to the category's account). Repeating income accepts `repeat.day: \"lastBusinessDay\"` (last business day Mon-Fri of each month, minus config holidays). Requires expected_rev from projection_items_list; fails with a conflict if the list changed meanwhile. Optional `scenario` (saved scenario id, default \"base\"): a scenario stores only its differences from its origin, so changes made in Base (payments marked as paid, new items) show in every scenario. With a scenario, only the difference from its origin is stored and expected_rev is the scenario rev from projection_items_list(scenario).", ProjectionItemsUpsertSchema.shape, projectionItemsUpsertAnnotations, withToolLogging("projection_items_upsert", async (p) => handleProjectionItemsUpsert(projectionCtx, p)));
  registerTool("projection_items_replace_series", "Replace a whole payment series (all payments with that series.id) by a new list. Requires expected_rev from projection_items_list. Optional `scenario` (saved scenario id, default \"base\"): a scenario stores only its differences from its origin, so changes made in Base (payments marked as paid, new items) show in every scenario. expected_rev is the scenario rev when scenario is given.", ProjectionItemsReplaceSeriesSchema.shape, projectionItemsReplaceSeriesAnnotations, withToolLogging("projection_items_replace_series", async (p) => handleProjectionItemsReplaceSeries(projectionCtx, p)));
  registerTool("projection_items_mark_paid", "Mark a payment/income/transfer item as paid, linking the Firefly transaction journal ids that paid it (each must exist; they are added to the ones already linked). paid_amount is what these journals paid and is ADDED to what was already paid: if the total reaches the amount it becomes paid, otherwise partial. Requires expected_rev from projection_items_list. On a repeating income it only links the deposits (status does not change): each deposit within ±incomeGraceDays days of an occurrence marks it as received and it stops counting as pending. BASE ONLY (no scenario param): mark payments as paid in Base and every scenario sees it. On a transfer item every journal must be a Firefly transfer with the same source and destination accounts as the item (the amount need not match; paid_amount is ignored and it becomes paid). On a repeating transfer only one occurrence is marked: pass `occurrence` (YYYY-MM) or omit it to deduce it from the journal dates (nearest pending occurrence, at most 15 days away); the status does not change.", ProjectionItemsMarkPaidSchema.shape, projectionItemsMarkPaidAnnotations, withToolLogging("projection_items_mark_paid", async (p) => handleProjectionItemsMarkPaid(projectionCtx, p)));
  registerTool("projection_items_delete", "Delete a projection item by id, or a whole payment series by series_id (exactly one). Requires expected_rev from projection_items_list. Optional `scenario` (saved scenario id, default \"base\"): a scenario stores only its differences from its origin, so changes made in Base (payments marked as paid, new items) show in every scenario. In a scenario the item is only left out of that scenario; expected_rev is the scenario rev.", ProjectionItemsDeleteSchema.shape, projectionItemsDeleteAnnotations, withToolLogging("projection_items_delete", async (p) => handleProjectionItemsDelete(projectionCtx, p)));
  registerTool("projection_items_export", "Export all stored projection items as json or markdown. Optional `scenario` (default \"base\") exports the items resolved for that saved scenario.", ProjectionItemsExportSchema.shape, projectionItemsExportAnnotations, withToolLogging("projection_items_export", async (p) => handleProjectionItemsExport(projectionCtx, p)));
  registerTool("projection_scenarios_list", "List saved projection scenarios (id, name, what each is based on, number of changes, last update). A scenario is a named set of differences from its origin (Base, another scenario or empty); the configuration is shared. It stores only its differences, so Base changes (paid payments, new items) show in every scenario.", ProjectionScenariosListSchema.shape, projectionScenariosListAnnotations, withToolLogging("projection_scenarios_list", async () => handleProjectionScenariosList(projectionCtx)));
  registerTool("projection_scenario_create", "Create a saved scenario. from=\"base\" (default) starts from the main items; from=\"empty\" starts from scratch with no items; from=<scenario id> makes a copy of another scenario (linked to it: the origin cannot be deleted while this one exists). It stores only its differences from the origin, so Base changes (paid payments, new items) show in every scenario. Edit it with projection_items_* using `scenario`; compute it with projection_get `scenario` / `compare`.", ProjectionScenarioCreateSchema.shape, projectionScenarioCreateAnnotations, withToolLogging("projection_scenario_create", async (p) => handleProjectionScenarioCreate(projectionCtx, p)));
  registerTool("projection_scenario_rename", "Rename a saved scenario (the id does not change).", ProjectionScenarioRenameSchema.shape, projectionScenarioRenameAnnotations, withToolLogging("projection_scenario_rename", async (p) => handleProjectionScenarioRename(projectionCtx, p)));
  registerTool("projection_scenario_delete", "Delete a saved scenario. Refused while another scenario is based on it (delete or rebase those first). Base is never touched.", ProjectionScenarioDeleteSchema.shape, projectionScenarioDeleteAnnotations, withToolLogging("projection_scenario_delete", async (p) => handleProjectionScenarioDelete(projectionCtx, p)));
  registerTool("projection_scenario_diff", "Show what a scenario changes with respect to its origin: added and modified items (same row format as projection_items_list) and removed ids, plus what it is based on.", ProjectionScenarioDiffSchema.shape, projectionScenarioDiffAnnotations, withToolLogging("projection_scenario_diff", async (p) => handleProjectionScenarioDiff(projectionCtx, p)));
  registerTool("projection_config_update", "Update the projection configuration with a partial patch (horizonMonths, historyMonths, excludedCategories, subscriptionOnlyCategories, excludedAccountIds, holidays ([YYYY-MM-DD] non-business days), budgetGroups ({\"<Firefly budget name>\": [\"<category>\"]}: manual fallback of which categories belong to each budget group of variable spending, only for categories whose budget cannot be deduced from Firefly), debtLinks, fxOverrides, rangeMode, accounts: {incomeAccountId, fundAccountId, cards:[{accountId, cutDay, payDay, fromAccountId, rule statement|fixed, fixedAmount, paymentOverrides:[{month, amount}]}], defaultAccountId, nonSpendingAccountIds [asset ids the inference never picks], categoryAccounts {category: accountId}, billAccounts {billId: accountId}, fundedVia {accountId: fund or income account id} (real route: that account is always funded from that source; the income account first funds the others, sends its residual to the fund, then the fund funds these)} (balance by account and credit cards). Money between own accounts follows one automatic policy: on each salary day every account with payments receives what it needs until the next salary (from the income account, then the fund), the income account keeps its own payments, the rest goes to the fund; removed options are ignored. accounts is merged by key: send only the keys you change; each key replaces its stored value; null removes the key). No expected_rev needed. Returns the resulting config.", ProjectionConfigUpdateSchema.shape, projectionConfigUpdateAnnotations, withToolLogging("projection_config_update", async (p) => handleProjectionConfigUpdate(projectionCtx, p)));
  registerTool("projection_annotations_list", "List the notes and reminders of a scope (`scenario`, default \"base\"): returns its own document (rev, note, reminders with all their fields, including dismissed ones) and, separately, what it inherits from its chain of origins (read-only here: edit those with their own scenario id). The rev is the expected_rev that every projection_note_set / projection_reminder_* write on that scope requires. Notes and reminders are stored per scope: Base or a saved scenario, each with its own document and its own rev (independent of the items rev). A scenario sees its own plus those of its chain of origins (Base included when it descends from Base), most general first; Base sees only its own. Every note and reminder shown in projection_get states the scenario it comes from, and the tools here only edit the scope given in `scenario`.", ProjectionAnnotationsListSchema.shape, projectionAnnotationsListAnnotations, withToolLogging("projection_annotations_list", async (p) => handleProjectionAnnotationsList(projectionCtx, p)));
  registerTool("projection_note_set", "Set the free-text note of a scope (`scenario`, default \"base\"; max 4000 characters, line breaks kept). An empty text deletes the note. The note appears in projection_get (section Notas) and in the Cost Explorer for that scope and every scenario that descends from it. Requires expected_rev from projection_annotations_list (same scenario); fails with a conflict if the document changed meanwhile. Notes and reminders are stored per scope: Base or a saved scenario, each with its own document and its own rev (independent of the items rev). A scenario sees its own plus those of its chain of origins (Base included when it descends from Base), most general first; Base sees only its own. Every note and reminder shown in projection_get states the scenario it comes from, and the tools here only edit the scope given in `scenario`.", ProjectionNoteSetSchema.shape, projectionNoteSetAnnotations, withToolLogging("projection_note_set", async (p) => handleProjectionNoteSet(projectionCtx, p)));
  registerTool("projection_reminder_upsert", "Create or replace one reminder in a scope (`scenario`, default \"base\"), matched by id; if `reminder.id` is missing a unique slug is generated from the text. Exactly one of: `date` (YYYY-MM-DD, due that day; or YYYY-MM, due the last day of the month; it closes by itself once the date has passed), `itemId` (a payment item: it takes the item's date, follows it if it moves, and closes when the item is paid), or `seriesId` (a payment series: one reminder per pending payment of the series, each closing when that payment is paid). `leadDays` (0-90, default 7) are the days of notice: the reminder appears in projection_get from (due date - leadDays) and is shown as overdue when an unpaid item's date has passed. If an itemId/seriesId no longer matches an item, projection_get warns (reminderItemMissing). Requires expected_rev from projection_annotations_list. Notes and reminders are stored per scope: Base or a saved scenario, each with its own document and its own rev (independent of the items rev). A scenario sees its own plus those of its chain of origins (Base included when it descends from Base), most general first; Base sees only its own. Every note and reminder shown in projection_get states the scenario it comes from, and the tools here only edit the scope given in `scenario`.", ProjectionReminderUpsertSchema.shape, projectionReminderUpsertAnnotations, withToolLogging("projection_reminder_upsert", async (p) => handleProjectionReminderUpsert(projectionCtx, p)));
  registerTool("projection_reminder_dismiss", "Dismiss a reminder so it stops showing, keeping it stored. Without item_id the whole reminder is dismissed; with item_id (series reminders only) just that payment's occurrence. Requires expected_rev from projection_annotations_list (same scenario). Notes and reminders are stored per scope: Base or a saved scenario, each with its own document and its own rev (independent of the items rev). A scenario sees its own plus those of its chain of origins (Base included when it descends from Base), most general first; Base sees only its own. Every note and reminder shown in projection_get states the scenario it comes from, and the tools here only edit the scope given in `scenario`.", ProjectionReminderDismissSchema.shape, projectionReminderDismissAnnotations, withToolLogging("projection_reminder_dismiss", async (p) => handleProjectionReminderDismiss(projectionCtx, p)));
  registerTool("projection_reminder_delete", "Permanently delete a reminder from a scope (`scenario`, default \"base\"). Use projection_reminder_dismiss to keep it stored but hidden. Requires expected_rev from projection_annotations_list (same scenario). Notes and reminders are stored per scope: Base or a saved scenario, each with its own document and its own rev (independent of the items rev). A scenario sees its own plus those of its chain of origins (Base included when it descends from Base), most general first; Base sees only its own. Every note and reminder shown in projection_get states the scenario it comes from, and the tools here only edit the scope given in `scenario`.", ProjectionReminderDeleteSchema.shape, projectionReminderDeleteAnnotations, withToolLogging("projection_reminder_delete", async (p) => handleProjectionReminderDelete(projectionCtx, p)));

  logger.info(buildProfileSummary(profileEnv, accessMap, registeredCount));

  return server;
}

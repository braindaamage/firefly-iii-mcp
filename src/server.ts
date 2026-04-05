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

export function createMcpServer(config: AppConfig): McpServer {
  const client = new FireflyClient(config.FIREFLY_BASE_URL, config.FIREFLY_API_TOKEN, {
    timeout: config.FIREFLY_API_TIMEOUT,
    maxPageFetch: config.MAX_PAGE_FETCH,
  });

  const server = new McpServer({
    name: "firefly-iii-mcp",
    version: "0.9.0",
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

  // ─── Budgets ─────────────────────────────────────────────────────────────────

  server.tool("budgets_list", "List budgets. Supports optional date range and page filters.", BudgetsListSchema.shape, budgetsListAnnotations, async (p) => handleBudgetsList(client, p));
  server.tool("budgets_get", "Get a budget by ID.", BudgetsGetSchema.shape, budgetsGetAnnotations, async (p) => handleBudgetsGet(client, p));
  server.tool("budgets_create", "Create a new budget. Supports auto-budget types: reset (fixed monthly amount) or rollover (carry over unused funds).", BudgetsCreateSchema.shape, budgetsCreateAnnotations, async (p) => handleBudgetsCreate(client, p));
  server.tool("budgets_update", "Update an existing budget by ID.", BudgetsUpdateSchema.shape, budgetsUpdateAnnotations, async (p) => handleBudgetsUpdate(client, p));
  server.tool("budgets_delete", "Delete a budget by ID. This is irreversible.", BudgetsDeleteSchema.shape, budgetsDeleteAnnotations, async (p) => handleBudgetsDelete(client, p));
  server.tool("budgets_transactions", "List transactions for a budget. Supports date range and type filters.", BudgetsTransactionsSchema.shape, budgetsTransactionsAnnotations, async (p) => handleBudgetsTransactions(client, p));
  server.tool("budget_limits_list", "List spending limits for a budget. Supports date range filter.", BudgetLimitsListSchema.shape, budgetLimitsListAnnotations, async (p) => handleBudgetLimitsList(client, p));
  server.tool("budget_limits_create", "Create a spending limit for a budget within a date range.", BudgetLimitsCreateSchema.shape, budgetLimitsCreateAnnotations, async (p) => handleBudgetLimitsCreate(client, p));
  server.tool("budget_limits_update", "Update a budget spending limit by ID.", BudgetLimitsUpdateSchema.shape, budgetLimitsUpdateAnnotations, async (p) => handleBudgetLimitsUpdate(client, p));
  server.tool("budget_limits_delete", "Delete a budget spending limit. This is irreversible.", BudgetLimitsDeleteSchema.shape, budgetLimitsDeleteAnnotations, async (p) => handleBudgetLimitsDelete(client, p));

  // ─── Piggy Banks ─────────────────────────────────────────────────────────────

  server.tool("piggy_banks_list", "List all piggy banks (savings goals).", PiggyBanksListSchema.shape, piggyBanksListAnnotations, async (p) => handlePiggyBanksList(client, p));
  server.tool("piggy_banks_get", "Get a piggy bank by ID.", PiggyBanksGetSchema.shape, piggyBanksGetAnnotations, async (p) => handlePiggyBanksGet(client, p));
  server.tool("piggy_banks_create", "Create a new piggy bank (savings goal) linked to an asset account.", PiggyBanksCreateSchema.shape, piggyBanksCreateAnnotations, async (p) => handlePiggyBanksCreate(client, p));
  server.tool("piggy_banks_update", "Update an existing piggy bank by ID.", PiggyBanksUpdateSchema.shape, piggyBanksUpdateAnnotations, async (p) => handlePiggyBanksUpdate(client, p));
  server.tool("piggy_banks_delete", "Delete a piggy bank by ID. This is irreversible.", PiggyBanksDeleteSchema.shape, piggyBanksDeleteAnnotations, async (p) => handlePiggyBanksDelete(client, p));
  server.tool("piggy_banks_events", "List transaction events for a piggy bank.", PiggyBanksEventsSchema.shape, piggyBanksEventsAnnotations, async (p) => handlePiggyBanksEvents(client, p));

  // ─── Bills ───────────────────────────────────────────────────────────────────

  server.tool("bills_list", "List bills (recurring subscriptions). Supports date range and page filters.", BillsListSchema.shape, billsListAnnotations, async (p) => handleBillsList(client, p));
  server.tool("bills_get", "Get a bill by ID.", BillsGetSchema.shape, billsGetAnnotations, async (p) => handleBillsGet(client, p));
  server.tool("bills_create", "Create a new bill (recurring subscription). repeat_freq: weekly, monthly, quarterly, half-year, yearly.", BillsCreateSchema.shape, billsCreateAnnotations, async (p) => handleBillsCreate(client, p));
  server.tool("bills_update", "Update an existing bill by ID.", BillsUpdateSchema.shape, billsUpdateAnnotations, async (p) => handleBillsUpdate(client, p));
  server.tool("bills_delete", "Delete a bill by ID. This is irreversible.", BillsDeleteSchema.shape, billsDeleteAnnotations, async (p) => handleBillsDelete(client, p));
  server.tool("bills_transactions", "List transactions linked to a bill. Supports date range and type filters.", BillsTransactionsSchema.shape, billsTransactionsAnnotations, async (p) => handleBillsTransactions(client, p));
  server.tool("bills_rules", "List rules associated with a bill.", BillsRulesSchema.shape, billsRulesAnnotations, async (p) => handleBillsRules(client, p));

  // ─── Recurrences ─────────────────────────────────────────────────────────────

  server.tool("recurrences_list", "List all recurring transactions.", RecurrencesListSchema.shape, recurrencesListAnnotations, async (p) => handleRecurrencesList(client, p));
  server.tool("recurrences_get", "Get a recurring transaction by ID.", RecurrencesGetSchema.shape, recurrencesGetAnnotations, async (p) => handleRecurrencesGet(client, p));
  server.tool("recurrences_create", "Create a recurring transaction. repetitions[].type: daily, weekly, ndom, monthly, yearly. weekend: 1=ignore, 2=postpone to Monday, 3=move to Friday, 4=skip.", RecurrencesCreateSchema.shape, recurrencesCreateAnnotations, async (p) => handleRecurrencesCreate(client, p));
  server.tool("recurrences_update", "Update a recurring transaction by ID.", RecurrencesUpdateSchema.shape, recurrencesUpdateAnnotations, async (p) => handleRecurrencesUpdate(client, p));
  server.tool("recurrences_delete", "Delete a recurring transaction by ID. This is irreversible.", RecurrencesDeleteSchema.shape, recurrencesDeleteAnnotations, async (p) => handleRecurrencesDelete(client, p));
  server.tool("recurrences_trigger", "Trigger all pending recurring transactions for today (or a specific date).", RecurrencesTriggerSchema.shape, recurrencesTriggerAnnotations, async (p) => handleRecurrencesTrigger(client, p));

  // ─── Currencies ───────────────────────────────────────────────────────────────

  server.tool("currencies_list", "List all currencies.", CurrenciesListSchema.shape, currenciesListAnnotations, async (p) => handleCurrenciesList(client, p));
  server.tool("currencies_get", "Get a currency by its code (e.g. EUR, USD).", CurrenciesGetSchema.shape, currenciesGetAnnotations, async (p) => handleCurrenciesGet(client, p));
  server.tool("currencies_create", "Create a new currency with code, name, symbol, and decimal places.", CurrenciesCreateSchema.shape, currenciesCreateAnnotations, async (p) => handleCurrenciesCreate(client, p));
  server.tool("currencies_update", "Update an existing currency by code.", CurrenciesUpdateSchema.shape, currenciesUpdateAnnotations, async (p) => handleCurrenciesUpdate(client, p));
  server.tool("currencies_delete", "Delete a currency by code. This is irreversible.", CurrenciesDeleteSchema.shape, currenciesDeleteAnnotations, async (p) => handleCurrenciesDelete(client, p));
  server.tool("currencies_enable", "Enable a currency (make it available for use).", CurrenciesEnableSchema.shape, currenciesEnableAnnotations, async (p) => handleCurrenciesEnable(client, p));
  server.tool("currencies_disable", "Disable a currency.", CurrenciesDisableSchema.shape, currenciesDisableAnnotations, async (p) => handleCurrenciesDisable(client, p));
  server.tool("currencies_set_primary", "Set a currency as the primary/default currency for this Firefly III instance.", CurrenciesSetPrimarySchema.shape, currenciesSetPrimaryAnnotations, async (p) => handleCurrenciesSetPrimary(client, p));
  server.tool("currencies_get_primary", "Get the current primary/default currency.", CurrenciesGetPrimarySchema.shape, currenciesGetPrimaryAnnotations, async (p) => handleCurrenciesGetPrimary(client, p));
  server.tool("exchange_rates_list", "List stored exchange rates.", ExchangeRatesListSchema.shape, exchangeRatesListAnnotations, async (p) => handleExchangeRatesList(client, p));
  server.tool("exchange_rates_get", "Get the exchange rate between two currencies on a given date.", ExchangeRatesGetSchema.shape, exchangeRatesGetAnnotations, async (p) => handleExchangeRatesGet(client, p));
  server.tool("exchange_rates_create", "Store an exchange rate between two currencies.", ExchangeRatesCreateSchema.shape, exchangeRatesCreateAnnotations, async (p) => handleExchangeRatesCreate(client, p));

  // ─── Search ───────────────────────────────────────────────────────────────────

  server.tool(
    "search_transactions",
    "Search transactions using a query string. Supports operators: account_is:<name>, source_account_contains:<text>, destination_account_contains:<text>, amount_is:<n>, amount_more:<n>, amount_less:<n>, date_is:<YYYY-MM-DD>, date_before:<YYYY-MM-DD>, date_after:<YYYY-MM-DD>, description_contains:<text>, description_starts:<text>, category_is:<name>, budget_is:<name>, tag_is:<name>, has_any_category:true/false, has_any_budget:true/false, has_any_tag:true/false, has_attachments:true/false. Prefix with - to negate.",
    SearchTransactionsSchema.shape,
    searchTransactionsAnnotations,
    async (p) => handleSearchTransactions(client, p)
  );
  server.tool("search_accounts", "Search accounts by name. Optionally filter by type (asset, expense, revenue, liability, cash).", SearchAccountsSchema.shape, searchAccountsAnnotations, async (p) => handleSearchAccounts(client, p));

  // ─── Autocomplete ─────────────────────────────────────────────────────────────

  server.tool("autocomplete_accounts", "Get account name suggestions for a partial query. Useful for finding account IDs.", AutocompleteAccountsSchema.shape, autocompleteAccountsAnnotations, async (p) => handleAutocompleteAccounts(client, p));
  server.tool("autocomplete_categories", "Get category name suggestions for a partial query.", AutocompleteCategoriesSchema.shape, autocompleteCategoriesAnnotations, async (p) => handleAutocompleteCategories(client, p));
  server.tool("autocomplete_tags", "Get tag suggestions for a partial query.", AutocompleteTagsSchema.shape, autocompleteTagsAnnotations, async (p) => handleAutocompleteTags(client, p));
  server.tool("autocomplete_budgets", "Get budget name suggestions for a partial query.", AutocompleteBudgetsSchema.shape, autocompleteBudgetsAnnotations, async (p) => handleAutocompleteBudgets(client, p));
  server.tool("autocomplete_bills", "Get bill name suggestions for a partial query.", AutocompleteBillsSchema.shape, autocompleteBillsAnnotations, async (p) => handleAutocompleteBills(client, p));
  server.tool("autocomplete_currencies", "Get currency suggestions for a partial query.", AutocompleteCurrenciesSchema.shape, autocompleteCurrenciesAnnotations, async (p) => handleAutocompleteCurrencies(client, p));
  server.tool("autocomplete_piggy_banks", "Get piggy bank name suggestions for a partial query.", AutocompletePiggyBanksSchema.shape, autocompletePiggyBanksAnnotations, async (p) => handleAutocompletePiggyBanks(client, p));
  server.tool("autocomplete_rules", "Get rule name suggestions for a partial query.", AutocompleteRulesSchema.shape, autocompleteRulesAnnotations, async (p) => handleAutocompleteRules(client, p));
  server.tool("autocomplete_descriptions", "Get transaction description suggestions for a partial query.", AutocompleteDescriptionsSchema.shape, autocompleteDescriptionsAnnotations, async (p) => handleAutocompleteDescriptions(client, p));

  // ─── Reports: Summary ─────────────────────────────────────────────────────────

  server.tool("reports_summary", "Get a financial summary for a date range: net worth, balance, income, expenses, bills paid/unpaid.", ReportsSummarySchema.shape, reportsSummaryAnnotations, async (p) => handleReportsSummary(client, p));

  // ─── Reports: Expense Insights ────────────────────────────────────────────────

  server.tool("reports_expense_by_category", "Get expenses grouped by category for a date range.", ReportsExpenseByCategorySchema.shape, reportsExpenseByCategoryAnnotations, async (p) => handleReportsExpenseByCategory(client, p));
  server.tool("reports_expense_by_budget", "Get expenses grouped by budget for a date range.", ReportsExpenseByBudgetSchema.shape, reportsExpenseByBudgetAnnotations, async (p) => handleReportsExpenseByBudget(client, p));
  server.tool("reports_expense_by_account", "Get expenses grouped by expense account for a date range.", ReportsExpenseByAccountSchema.shape, reportsExpenseByAccountAnnotations, async (p) => handleReportsExpenseByAccount(client, p));
  server.tool("reports_expense_by_tag", "Get expenses grouped by tag for a date range.", ReportsExpenseByTagSchema.shape, reportsExpenseByTagAnnotations, async (p) => handleReportsExpenseByTag(client, p));
  server.tool("reports_expense_by_bill", "Get expenses grouped by bill for a date range.", ReportsExpenseByBillSchema.shape, reportsExpenseByBillAnnotations, async (p) => handleReportsExpenseByBill(client, p));
  server.tool("reports_expense_total", "Get total expenses for a date range.", ReportsExpenseTotalSchema.shape, reportsExpenseTotalAnnotations, async (p) => handleReportsExpenseTotal(client, p));

  // ─── Reports: Income Insights ─────────────────────────────────────────────────

  server.tool("reports_income_by_category", "Get income grouped by category for a date range.", ReportsIncomeByCategorySchema.shape, reportsIncomeByCategoryAnnotations, async (p) => handleReportsIncomeByCategory(client, p));
  server.tool("reports_income_by_account", "Get income grouped by revenue account for a date range.", ReportsIncomeByAccountSchema.shape, reportsIncomeByAccountAnnotations, async (p) => handleReportsIncomeByAccount(client, p));
  server.tool("reports_income_by_tag", "Get income grouped by tag for a date range.", ReportsIncomeByTagSchema.shape, reportsIncomeByTagAnnotations, async (p) => handleReportsIncomeByTag(client, p));
  server.tool("reports_income_total", "Get total income for a date range.", ReportsIncomeTotalSchema.shape, reportsIncomeTotalAnnotations, async (p) => handleReportsIncomeTotal(client, p));
  server.tool("reports_transfer_total", "Get total transfers for a date range.", ReportsTransferTotalSchema.shape, reportsTransferTotalAnnotations, async (p) => handleReportsTransferTotal(client, p));

  // ─── Reports: Charts ──────────────────────────────────────────────────────────

  server.tool("charts_account_overview", "Get account balance chart data (time series) for a date range.", ChartsAccountOverviewSchema.shape, chartsAccountOverviewAnnotations, async (p) => handleChartsAccountOverview(client, p));
  server.tool("charts_budget_overview", "Get budget spending chart data for a date range.", ChartsBudgetOverviewSchema.shape, chartsBudgetOverviewAnnotations, async (p) => handleChartsBudgetOverview(client, p));
  server.tool("charts_category_overview", "Get category spending chart data for a date range.", ChartsCategoryOverviewSchema.shape, chartsCategoryOverviewAnnotations, async (p) => handleChartsCategoryOverview(client, p));

  // ─── Attachments ──────────────────────────────────────────────────────────────

  server.tool("attachments_list", "List all attachments. Optionally specify page.", AttachmentsListSchema.shape, attachmentsListAnnotations, async (p) => handleAttachmentsList(client, p));
  server.tool("attachments_get", "Get a single attachment by ID.", AttachmentsGetSchema.shape, attachmentsGetAnnotations, async (p) => handleAttachmentsGet(client, p));
  server.tool("attachments_create", "Create attachment metadata (filename, type, and ID of the resource to attach to). Supported types: Account, Bill, Budget, Category, PiggyBank, Tag, TransactionJournal.", AttachmentsCreateSchema.shape, attachmentsCreateAnnotations, async (p) => handleAttachmentsCreate(client, p));
  server.tool("attachments_update", "Update attachment metadata (filename, title, notes).", AttachmentsUpdateSchema.shape, attachmentsUpdateAnnotations, async (p) => handleAttachmentsUpdate(client, p));
  server.tool("attachments_delete", "Delete an attachment by ID.", AttachmentsDeleteSchema.shape, attachmentsDeleteAnnotations, async (p) => handleAttachmentsDelete(client, p));
  server.tool("attachments_upload", "Upload file content (base64-encoded) to an existing attachment.", AttachmentsUploadSchema.shape, attachmentsUploadAnnotations, async (p) => handleAttachmentsUpload(client, p));
  server.tool("attachments_download", "Download attachment file content, returned as base64-encoded string.", AttachmentsDownloadSchema.shape, attachmentsDownloadAnnotations, async (p) => handleAttachmentsDownload(client, p));

  return server;
}

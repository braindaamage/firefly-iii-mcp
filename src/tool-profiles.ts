import { logger } from "./logger.js";

export type ToolProfile =
  | "minimal"
  | "default"
  | "reporting"
  | "budget"
  | "automation"
  | "admin"
  | "full";

export type ToolCategory =
  | "accounts"
  | "transactions"
  | "categories"
  | "tags"
  | "budgets"
  | "bills"
  | "piggy_banks"
  | "recurrences"
  | "currencies"
  | "exchange_rates"
  | "rules"
  | "search"
  | "autocomplete"
  | "reports"
  | "attachments"
  | "projection";

type AccessLevel = "read" | "write";

const ALL_CATEGORIES: ToolCategory[] = [
  "accounts",
  "transactions",
  "categories",
  "tags",
  "budgets",
  "bills",
  "piggy_banks",
  "recurrences",
  "currencies",
  "exchange_rates",
  "rules",
  "search",
  "autocomplete",
  "reports",
  "attachments",
  "projection",
];

// ─── Tool Registry ────────────────────────────────────────────────────────────

interface ToolMeta {
  category: ToolCategory;
  level: AccessLevel;
}

export const TOOL_REGISTRY: Record<string, ToolMeta> = {
  // accounts
  accounts_list: { category: "accounts", level: "read" },
  accounts_get: { category: "accounts", level: "read" },
  accounts_transactions: { category: "accounts", level: "read" },
  accounts_create: { category: "accounts", level: "write" },
  accounts_update: { category: "accounts", level: "write" },
  accounts_delete: { category: "accounts", level: "write" },
  // transactions
  transactions_list: { category: "transactions", level: "read" },
  transactions_get: { category: "transactions", level: "read" },
  transaction_journals_get: { category: "transactions", level: "read" },
  transactions_create: { category: "transactions", level: "write" },
  transactions_update: { category: "transactions", level: "write" },
  transactions_delete: { category: "transactions", level: "write" },
  transaction_journals_delete: { category: "transactions", level: "write" },
  // categories
  categories_list: { category: "categories", level: "read" },
  categories_get: { category: "categories", level: "read" },
  categories_transactions: { category: "categories", level: "read" },
  categories_create: { category: "categories", level: "write" },
  categories_update: { category: "categories", level: "write" },
  categories_delete: { category: "categories", level: "write" },
  // tags
  tags_list: { category: "tags", level: "read" },
  tags_get: { category: "tags", level: "read" },
  tags_transactions: { category: "tags", level: "read" },
  tags_create: { category: "tags", level: "write" },
  tags_update: { category: "tags", level: "write" },
  tags_delete: { category: "tags", level: "write" },
  // budgets
  budgets_list: { category: "budgets", level: "read" },
  budgets_get: { category: "budgets", level: "read" },
  budgets_transactions: { category: "budgets", level: "read" },
  budget_limits_list: { category: "budgets", level: "read" },
  budgets_create: { category: "budgets", level: "write" },
  budgets_update: { category: "budgets", level: "write" },
  budgets_delete: { category: "budgets", level: "write" },
  budget_limits_create: { category: "budgets", level: "write" },
  budget_limits_update: { category: "budgets", level: "write" },
  budget_limits_delete: { category: "budgets", level: "write" },
  // bills
  bills_list: { category: "bills", level: "read" },
  bills_get: { category: "bills", level: "read" },
  bills_transactions: { category: "bills", level: "read" },
  bills_rules: { category: "bills", level: "read" },
  bills_create: { category: "bills", level: "write" },
  bills_update: { category: "bills", level: "write" },
  bills_delete: { category: "bills", level: "write" },
  // piggy_banks
  piggy_banks_list: { category: "piggy_banks", level: "read" },
  piggy_banks_get: { category: "piggy_banks", level: "read" },
  piggy_banks_events: { category: "piggy_banks", level: "read" },
  piggy_banks_create: { category: "piggy_banks", level: "write" },
  piggy_banks_update: { category: "piggy_banks", level: "write" },
  piggy_banks_delete: { category: "piggy_banks", level: "write" },
  // recurrences
  recurrences_list: { category: "recurrences", level: "read" },
  recurrences_get: { category: "recurrences", level: "read" },
  recurrences_create: { category: "recurrences", level: "write" },
  recurrences_update: { category: "recurrences", level: "write" },
  recurrences_delete: { category: "recurrences", level: "write" },
  recurrences_trigger: { category: "recurrences", level: "write" },
  // currencies
  currencies_list: { category: "currencies", level: "read" },
  currencies_get: { category: "currencies", level: "read" },
  currencies_get_primary: { category: "currencies", level: "read" },
  currencies_enable: { category: "currencies", level: "write" },
  currencies_disable: { category: "currencies", level: "write" },
  currencies_set_primary: { category: "currencies", level: "write" },
  currencies_create: { category: "currencies", level: "write" },
  currencies_update: { category: "currencies", level: "write" },
  currencies_delete: { category: "currencies", level: "write" },
  // exchange_rates
  exchange_rates_list: { category: "exchange_rates", level: "read" },
  exchange_rates_get: { category: "exchange_rates", level: "read" },
  exchange_rates_create: { category: "exchange_rates", level: "write" },
  // rules
  rules_list: { category: "rules", level: "read" },
  rules_get: { category: "rules", level: "read" },
  rule_groups_list: { category: "rules", level: "read" },
  rule_groups_get: { category: "rules", level: "read" },
  rule_groups_rules: { category: "rules", level: "read" },
  rules_create: { category: "rules", level: "write" },
  rules_update: { category: "rules", level: "write" },
  rules_delete: { category: "rules", level: "write" },
  rules_test: { category: "rules", level: "write" },
  rules_trigger: { category: "rules", level: "write" },
  rule_groups_create: { category: "rules", level: "write" },
  rule_groups_update: { category: "rules", level: "write" },
  rule_groups_delete: { category: "rules", level: "write" },
  rule_groups_test: { category: "rules", level: "write" },
  rule_groups_trigger: { category: "rules", level: "write" },
  // search (read-only)
  search_transactions: { category: "search", level: "read" },
  search_accounts: { category: "search", level: "read" },
  // autocomplete (read-only)
  autocomplete_accounts: { category: "autocomplete", level: "read" },
  autocomplete_categories: { category: "autocomplete", level: "read" },
  autocomplete_tags: { category: "autocomplete", level: "read" },
  autocomplete_budgets: { category: "autocomplete", level: "read" },
  autocomplete_bills: { category: "autocomplete", level: "read" },
  autocomplete_currencies: { category: "autocomplete", level: "read" },
  autocomplete_piggy_banks: { category: "autocomplete", level: "read" },
  autocomplete_rules: { category: "autocomplete", level: "read" },
  autocomplete_descriptions: { category: "autocomplete", level: "read" },
  // reports (read-only)
  reports_summary: { category: "reports", level: "read" },
  reports_expense_by_category: { category: "reports", level: "read" },
  reports_expense_by_budget: { category: "reports", level: "read" },
  reports_expense_by_account: { category: "reports", level: "read" },
  reports_expense_by_tag: { category: "reports", level: "read" },
  reports_expense_by_bill: { category: "reports", level: "read" },
  reports_expense_total: { category: "reports", level: "read" },
  reports_income_by_category: { category: "reports", level: "read" },
  reports_income_by_account: { category: "reports", level: "read" },
  reports_income_by_tag: { category: "reports", level: "read" },
  reports_income_total: { category: "reports", level: "read" },
  reports_transfer_total: { category: "reports", level: "read" },
  charts_account_overview: { category: "reports", level: "read" },
  charts_budget_overview: { category: "reports", level: "read" },
  charts_category_overview: { category: "reports", level: "read" },
  // attachments
  attachments_list: { category: "attachments", level: "read" },
  attachments_get: { category: "attachments", level: "read" },
  attachments_download: { category: "attachments", level: "read" },
  attachments_create: { category: "attachments", level: "write" },
  attachments_update: { category: "attachments", level: "write" },
  attachments_delete: { category: "attachments", level: "write" },
  attachments_upload: { category: "attachments", level: "write" },
  // projection (cash-flow projection, backed by firefly-cashflow-engine)
  projection_get: { category: "projection", level: "read" },
  projection_items_list: { category: "projection", level: "read" },
  projection_items_export: { category: "projection", level: "read" },
  projection_items_upsert: { category: "projection", level: "write" },
  projection_items_replace_series: { category: "projection", level: "write" },
  projection_items_mark_paid: { category: "projection", level: "write" },
  projection_items_delete: { category: "projection", level: "write" },
  projection_scenarios_list: { category: "projection", level: "read" },
  projection_scenario_diff: { category: "projection", level: "read" },
  projection_scenario_create: { category: "projection", level: "write" },
  projection_scenario_rename: { category: "projection", level: "write" },
  projection_scenario_delete: { category: "projection", level: "write" },
  projection_config_update: { category: "projection", level: "write" },
  projection_annotations_list: { category: "projection", level: "read" },
  projection_note_set: { category: "projection", level: "write" },
  projection_reminder_upsert: { category: "projection", level: "write" },
  projection_reminder_dismiss: { category: "projection", level: "write" },
  projection_reminder_delete: { category: "projection", level: "write" },
};

// ─── Preset Definitions ───────────────────────────────────────────────────────

interface CategoryAccess {
  category: ToolCategory;
  maxLevel: AccessLevel;
}

const PRESETS: Record<ToolProfile, CategoryAccess[]> = {
  minimal: [
    { category: "accounts", maxLevel: "read" },
    { category: "transactions", maxLevel: "read" },
    { category: "categories", maxLevel: "read" },
    { category: "search", maxLevel: "read" },
    { category: "reports", maxLevel: "read" },
  ],
  default: [
    { category: "accounts", maxLevel: "write" },
    { category: "transactions", maxLevel: "write" },
    { category: "categories", maxLevel: "write" },
    { category: "tags", maxLevel: "write" },
    { category: "bills", maxLevel: "read" },
    { category: "piggy_banks", maxLevel: "read" },
    { category: "budgets", maxLevel: "read" },
    { category: "search", maxLevel: "read" },
    { category: "autocomplete", maxLevel: "read" },
    { category: "reports", maxLevel: "read" },
    { category: "projection", maxLevel: "write" },
  ],
  reporting: ALL_CATEGORIES.map((c) => ({ category: c, maxLevel: "read" as const })),
  budget: [
    { category: "accounts", maxLevel: "read" },
    { category: "transactions", maxLevel: "read" },
    { category: "categories", maxLevel: "write" },
    { category: "budgets", maxLevel: "write" },
    { category: "search", maxLevel: "read" },
    { category: "reports", maxLevel: "read" },
    { category: "projection", maxLevel: "read" },
  ],
  automation: [
    { category: "accounts", maxLevel: "read" },
    { category: "transactions", maxLevel: "write" },
    { category: "categories", maxLevel: "read" },
    { category: "tags", maxLevel: "read" },
    { category: "rules", maxLevel: "write" },
    { category: "recurrences", maxLevel: "write" },
    { category: "search", maxLevel: "read" },
  ],
  admin: [
    { category: "accounts", maxLevel: "write" },
    { category: "currencies", maxLevel: "write" },
    { category: "exchange_rates", maxLevel: "write" },
    { category: "attachments", maxLevel: "write" },
    { category: "rules", maxLevel: "read" },
    { category: "recurrences", maxLevel: "read" },
  ],
  full: ALL_CATEGORIES.map((c) => ({ category: c, maxLevel: "write" as const })),
};

// ─── Resolution Logic ─────────────────────────────────────────────────────────

const VALID_PRESETS = new Set<string>([
  "minimal",
  "default",
  "reporting",
  "budget",
  "automation",
  "admin",
  "full",
]);

const VALID_CATEGORIES = new Set<string>(ALL_CATEGORIES);

function levelValue(level: AccessLevel): number {
  return level === "write" ? 1 : 0;
}

function addAccess(
  accessMap: Map<ToolCategory, AccessLevel>,
  category: ToolCategory,
  level: AccessLevel
): void {
  const current = accessMap.get(category);
  if (!current || levelValue(level) > levelValue(current)) {
    accessMap.set(category, level);
  }
}

export function parseProfile(envValue: string): Map<ToolCategory, AccessLevel> {
  const tokens = envValue
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  const accessMap = new Map<ToolCategory, AccessLevel>();
  let hasValidToken = false;

  for (const token of tokens) {
    if (VALID_PRESETS.has(token)) {
      for (const entry of PRESETS[token as ToolProfile]) {
        addAccess(accessMap, entry.category, entry.maxLevel);
      }
      hasValidToken = true;
      continue;
    }

    const [cat, levelSuffix] = token.split(":");
    if (VALID_CATEGORIES.has(cat)) {
      const level: AccessLevel = levelSuffix === "write" ? "write" : "read";
      addAccess(accessMap, cat as ToolCategory, level);
      hasValidToken = true;
    } else {
      logger.warn(`Unknown profile token: "${token}", ignoring`);
    }
  }

  if (!hasValidToken) {
    for (const entry of PRESETS.default) {
      addAccess(accessMap, entry.category, entry.maxLevel);
    }
  }

  return accessMap;
}

export function isToolEnabled(
  toolName: string,
  accessMap: Map<ToolCategory, AccessLevel>
): boolean {
  const meta = TOOL_REGISTRY[toolName];
  if (!meta) return false;

  const grantedLevel = accessMap.get(meta.category);
  if (!grantedLevel) return false;

  if (meta.level === "read") return true;
  return grantedLevel === "write";
}

export function getEnabledToolCount(
  accessMap: Map<ToolCategory, AccessLevel>
): number {
  return Object.keys(TOOL_REGISTRY).filter((name) =>
    isToolEnabled(name, accessMap)
  ).length;
}

export function buildProfileSummary(
  profileEnv: string,
  accessMap: Map<ToolCategory, AccessLevel>,
  registeredCount: number
): string {
  const categoryDetails = Array.from(accessMap.entries())
    .map(([cat, level]) => {
      const count = Object.values(TOOL_REGISTRY).filter(
        (m) =>
          m.category === cat &&
          (m.level === "read" || level === "write")
      ).length;
      return `${cat}: ${level} (${count})`;
    })
    .join(", ");

  return `Tool profile: "${profileEnv}" → ${registeredCount}/${Object.keys(TOOL_REGISTRY).length} tools registered\n  ${categoryDetails}`;
}

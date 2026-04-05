/**
 * Core TypeScript types for the Firefly III API v1.
 * These types represent the response structures from the API.
 */

// ─── Pagination ───────────────────────────────────────────────────────────────

export interface Pagination {
  total: number;
  count: number;
  per_page: number;
  current_page: number;
  total_pages: number;
}

export interface PaginatedMeta {
  pagination: Pagination;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginatedMeta;
  links?: {
    self: string;
    first: string;
    last: string;
    prev?: string;
    next?: string;
  };
}

export interface SingleResponse<T> {
  data: T;
}

// ─── Resource base ────────────────────────────────────────────────────────────

export interface ResourceData<T> {
  type: string;
  id: string;
  attributes: T;
  links?: {
    self: string;
  };
}

// ─── Accounts ─────────────────────────────────────────────────────────────────

export type AccountType =
  | "asset"
  | "expense"
  | "revenue"
  | "liability"
  | "liabilities"
  | "cash";

export type AccountRole =
  | "defaultAsset"
  | "sharedAsset"
  | "savingAsset"
  | "ccAsset"
  | "cashWalletAsset";

export type LiabilityType = "loan" | "debt" | "mortgage";
export type LiabilityDirection = "credit" | "debit";

export interface AccountAttributes {
  created_at: string;
  updated_at: string;
  active: boolean;
  order?: number;
  name: string;
  type: AccountType;
  account_role?: AccountRole | null;
  currency_id?: string;
  currency_code?: string;
  currency_symbol?: string;
  currency_decimal_places?: number;
  current_balance?: string;
  current_balance_date?: string;
  iban?: string | null;
  bic?: string | null;
  account_number?: string | null;
  opening_balance?: string;
  opening_balance_date?: string | null;
  virtual_balance?: string;
  include_net_worth?: boolean;
  credit_card_type?: string | null;
  monthly_payment_date?: string | null;
  liability_type?: LiabilityType | null;
  liability_direction?: LiabilityDirection | null;
  interest?: string | null;
  interest_period?: string | null;
  current_debt?: string | null;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  zoom_level?: number | null;
}

export type AccountData = ResourceData<AccountAttributes>;
export type AccountsResponse = PaginatedResponse<AccountData>;
export type AccountResponse = SingleResponse<AccountData>;

export interface AccountCreate {
  name: string;
  type: AccountType;
  iban?: string;
  bic?: string;
  account_number?: string;
  opening_balance?: string;
  opening_balance_date?: string;
  virtual_balance?: string;
  currency_id?: string;
  currency_code?: string;
  active?: boolean;
  order?: number;
  include_net_worth?: boolean;
  account_role?: AccountRole;
  credit_card_type?: string;
  monthly_payment_date?: string;
  liability_type?: LiabilityType;
  liability_direction?: LiabilityDirection;
  interest?: string;
  interest_period?: string;
  notes?: string;
  latitude?: number;
  longitude?: number;
  zoom_level?: number;
}

export type AccountUpdate = Partial<AccountCreate>;

// ─── Transactions ─────────────────────────────────────────────────────────────

export type TransactionType = "withdrawal" | "deposit" | "transfer" | "reconciliation";

export interface TransactionSplitAttributes {
  user?: string;
  transaction_journal_id?: string;
  type: TransactionType;
  date: string;
  order?: number;
  currency_id?: string;
  currency_code?: string;
  currency_symbol?: string;
  currency_decimal_places?: number;
  foreign_currency_id?: string | null;
  foreign_currency_code?: string | null;
  foreign_currency_symbol?: string | null;
  foreign_currency_decimal_places?: number | null;
  amount: string;
  foreign_amount?: string | null;
  description: string;
  source_id?: string | null;
  source_name?: string | null;
  source_iban?: string | null;
  source_type?: string;
  destination_id?: string | null;
  destination_name?: string | null;
  destination_iban?: string | null;
  destination_type?: string;
  budget_id?: string | null;
  budget_name?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  bill_id?: string | null;
  bill_name?: string | null;
  reconciled?: boolean;
  notes?: string | null;
  tags?: string[];
  internal_reference?: string | null;
  external_id?: string | null;
  original_source?: string;
  recurrence_id?: string | null;
  recurrence_total?: number | null;
  recurrence_count?: number | null;
  bunq_payment_id?: string | null;
  import_hash_v2?: string | null;
  sepa_cc?: string | null;
  sepa_ct_op?: string | null;
  sepa_ct_id?: string | null;
  sepa_db?: string | null;
  sepa_country?: string | null;
  sepa_ep?: string | null;
  sepa_ci?: string | null;
  sepa_batch_id?: string | null;
  interest_date?: string | null;
  book_date?: string | null;
  process_date?: string | null;
  due_date?: string | null;
  payment_date?: string | null;
  invoice_date?: string | null;
  longitude?: number | null;
  latitude?: number | null;
  zoom_level?: number | null;
  has_attachments?: boolean;
}

export interface TransactionGroupAttributes {
  created_at: string;
  updated_at: string;
  user?: string;
  group_title?: string | null;
  transactions: TransactionSplitAttributes[];
}

export type TransactionData = ResourceData<TransactionGroupAttributes>;
export type TransactionsResponse = PaginatedResponse<TransactionData>;
export type TransactionResponse = SingleResponse<TransactionData>;

export interface TransactionSplitCreate {
  type: TransactionType;
  date: string;
  amount: string;
  description: string;
  order?: number;
  currency_id?: string;
  currency_code?: string;
  foreign_amount?: string;
  foreign_currency_id?: string;
  foreign_currency_code?: string;
  budget_id?: string;
  budget_name?: string;
  category_id?: string;
  category_name?: string;
  source_id?: string;
  source_name?: string;
  destination_id?: string;
  destination_name?: string;
  reconciled?: boolean;
  piggy_bank_id?: string;
  piggy_bank_name?: string;
  bill_id?: string;
  bill_name?: string;
  tags?: string[];
  notes?: string;
  internal_reference?: string;
  external_id?: string;
  external_url?: string;
  interest_date?: string;
  book_date?: string;
  process_date?: string;
  due_date?: string;
  payment_date?: string;
  invoice_date?: string;
  longitude?: number;
  latitude?: number;
  zoom_level?: number;
}

export interface TransactionCreate {
  error_if_duplicate_hash?: boolean;
  apply_rules?: boolean;
  fire_webhooks?: boolean;
  group_title?: string;
  transactions: TransactionSplitCreate[];
}

export interface TransactionSplitUpdate extends Partial<TransactionSplitCreate> {
  transaction_journal_id?: string;
}

export interface TransactionUpdate {
  apply_rules?: boolean;
  fire_webhooks?: boolean;
  group_title?: string;
  transactions: TransactionSplitUpdate[];
}

// ─── Categories ───────────────────────────────────────────────────────────────

export interface CategoryAttributes {
  created_at: string;
  updated_at: string;
  name: string;
  notes?: string | null;
  spent?: Array<{
    currency_id: string;
    currency_code: string;
    currency_symbol: string;
    currency_decimal_places: number;
    sum: string;
  }>;
  earned?: Array<{
    currency_id: string;
    currency_code: string;
    currency_symbol: string;
    currency_decimal_places: number;
    sum: string;
  }>;
}

export type CategoryData = ResourceData<CategoryAttributes>;
export type CategoriesResponse = PaginatedResponse<CategoryData>;
export type CategoryResponse = SingleResponse<CategoryData>;

export interface CategoryCreate {
  name: string;
  notes?: string;
}

export type CategoryUpdate = Partial<CategoryCreate>;

// ─── Tags ─────────────────────────────────────────────────────────────────────

export interface TagAttributes {
  created_at: string;
  updated_at: string;
  tag: string;
  date?: string | null;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  zoom_level?: number | null;
}

export type TagData = ResourceData<TagAttributes>;
export type TagsResponse = PaginatedResponse<TagData>;
export type TagResponse = SingleResponse<TagData>;

export interface TagCreate {
  tag: string;
  date?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  zoom_level?: number;
}

export type TagUpdate = Partial<TagCreate>;

// ─── Budgets ──────────────────────────────────────────────────────────────────

export type AutoBudgetType = "reset" | "rollover" | "none";
export type AutoBudgetPeriod =
  | "daily"
  | "weekly"
  | "monthly"
  | "quarterly"
  | "half-year"
  | "yearly";

export interface BudgetAttributes {
  created_at: string;
  updated_at: string;
  name: string;
  active: boolean;
  notes?: string | null;
  order?: number;
  auto_budget_type?: AutoBudgetType;
  auto_budget_currency_id?: string | null;
  auto_budget_currency_code?: string | null;
  auto_budget_amount?: string | null;
  auto_budget_period?: AutoBudgetPeriod | null;
  spent?: Array<{ currency_code: string; sum: string }>;
}

export type BudgetData = ResourceData<BudgetAttributes>;
export type BudgetsResponse = PaginatedResponse<BudgetData>;
export type BudgetResponse = SingleResponse<BudgetData>;

export interface BudgetCreate {
  name: string;
  active?: boolean;
  order?: number;
  notes?: string;
  auto_budget_type?: AutoBudgetType;
  auto_budget_currency_id?: string;
  auto_budget_currency_code?: string;
  auto_budget_amount?: string;
  auto_budget_period?: AutoBudgetPeriod;
}

export type BudgetUpdate = Partial<BudgetCreate>;

// ─── Currencies ───────────────────────────────────────────────────────────────

export interface CurrencyAttributes {
  created_at: string;
  updated_at: string;
  enabled: boolean;
  default: boolean;
  code: string;
  name: string;
  symbol: string;
  decimal_places: number;
}

export type CurrencyData = ResourceData<CurrencyAttributes>;
export type CurrenciesResponse = PaginatedResponse<CurrencyData>;
export type CurrencyResponse = SingleResponse<CurrencyData>;

export interface CurrencyCreate {
  enabled?: boolean;
  default?: boolean;
  code: string;
  name: string;
  symbol: string;
  decimal_places: number;
}

export type CurrencyUpdate = Partial<CurrencyCreate>;

// ─── About ────────────────────────────────────────────────────────────────────

export interface AboutData {
  version: string;
  api_version: string;
  php_version: string;
  os: string;
  driver: string;
}

export interface AboutResponse {
  data: AboutData;
}

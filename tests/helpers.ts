import { FireflyClient } from "../src/client/firefly-client.js";

export interface TestConfig {
  baseUrl: string;
  apiToken: string;
  timeout: number;
  maxPageFetch: number;
}

export function getTestConfig(): TestConfig {
  return {
    baseUrl: process.env.FIREFLY_BASE_URL!,
    apiToken: process.env.FIREFLY_API_TOKEN!,
    timeout: Number(process.env.FIREFLY_API_TIMEOUT ?? 30000),
    maxPageFetch: Number(process.env.MAX_PAGE_FETCH ?? 10),
  };
}

// ─── Response shapes ──────────────────────────────────────────────────────────

interface SingleItemResponse {
  data: {
    id: string;
    attributes: Record<string, unknown>;
  };
}

// ─── Public resource types ────────────────────────────────────────────────────

export interface CreatedAccount {
  id: string;
  attributes: Record<string, unknown>;
}

export interface CreatedTransaction {
  id: string;
  attributes: Record<string, unknown>;
}

export interface CreatedCategory {
  id: string;
  attributes: Record<string, unknown>;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export async function createTestAccount(
  client: FireflyClient,
  overrides?: Record<string, unknown>
): Promise<CreatedAccount> {
  const payload = {
    name: `Test Account ${Date.now()}`,
    type: "asset",
    account_role: "defaultAsset",
    currency_code: "EUR",
    ...overrides,
  };
  const result = await client.post<SingleItemResponse>("/accounts", payload);
  return result.data;
}

export interface CreateTestTransactionOverrides {
  type?: string;
  date?: string;
  amount?: string;
  description?: string;
  source_id?: string;
  source_name?: string;
  destination_id?: string;
  destination_name?: string;
  category_name?: string;
  budget_id?: string;
  bill_id?: string;
  tags?: string[];
  notes?: string;
  currency_code?: string;
  foreign_amount?: string;
  foreign_currency_code?: string;
}

export async function createTestTransaction(
  client: FireflyClient,
  overrides?: CreateTestTransactionOverrides
): Promise<CreatedTransaction> {
  const payload = {
    transactions: [
      {
        type: "withdrawal",
        date: new Date().toISOString().split("T")[0],
        amount: "10.00",
        description: `Test Transaction ${Date.now()}`,
        source_name: "Test Source Account",
        destination_name: "Test Destination",
        ...overrides,
      },
    ],
  };
  const result = await client.post<SingleItemResponse>("/transactions", payload);
  return result.data;
}

export async function createTestCategory(
  client: FireflyClient,
  name?: string
): Promise<CreatedCategory> {
  const payload = {
    name: name ?? `Test Category ${Date.now()}`,
  };
  const result = await client.post<SingleItemResponse>("/categories", payload);
  return result.data;
}

export interface CreatedBudget {
  id: string;
  attributes: Record<string, unknown>;
}

export interface CreatedPiggyBank {
  id: string;
  attributes: Record<string, unknown>;
}

export interface CreatedBill {
  id: string;
  attributes: Record<string, unknown>;
}

export async function createTestBudget(
  client: FireflyClient,
  name?: string
): Promise<CreatedBudget> {
  const result = await client.post<SingleItemResponse>("/budgets", {
    name: name ?? `Test Budget ${Date.now()}`,
    active: true,
  });
  return result.data;
}

export async function createTestPiggyBank(
  client: FireflyClient,
  accountId: string,
  name?: string
): Promise<CreatedPiggyBank> {
  const result = await client.post<SingleItemResponse>("/piggy-banks", {
    name: name ?? `Test Piggy Bank ${Date.now()}`,
    accounts: [{ account_id: accountId }],
    target_amount: "500.00",
    transaction_currency_code: "EUR",
    start_date: new Date().toISOString().split("T")[0],
  });
  return result.data;
}

export async function createTestBill(
  client: FireflyClient,
  name?: string
): Promise<CreatedBill> {
  const result = await client.post<SingleItemResponse>("/bills", {
    name: name ?? `Test Bill ${Date.now()}`,
    amount_min: "10.00",
    amount_max: "50.00",
    date: new Date().toISOString().split("T")[0],
    repeat_freq: "monthly",
    currency_code: "EUR",
    active: true,
  });
  return result.data;
}

// ─── Cleanup ──────────────────────────────────────────────────────────────────

export interface CreatedRecurrence {
  id: string;
  attributes: Record<string, unknown>;
}

export interface CreatedCurrency {
  id: string;
  code: string;
  attributes: Record<string, unknown>;
}

export async function createTestRecurrence(
  client: FireflyClient,
  title?: string,
  sourceId?: string,
  destinationId?: string
): Promise<CreatedRecurrence> {
  // v6 requires source_id/destination_id (source_name causes 500 in FF III v6.5.9)
  // Also requires nr_of_repetitions or repeat_until (not both)
  const result = await client.post<SingleItemResponse>("/recurrences", {
    type: "withdrawal",
    title: title ?? `Test Recurrence ${Date.now()}`,
    first_date: new Date().toISOString().split("T")[0],
    active: true,
    apply_rules: false,
    nr_of_repetitions: 3,
    repetitions: [{ type: "monthly", moment: "1", skip: 0, weekend: 1 }],
    transactions: [
      {
        description: `Test recurrence txn ${Date.now()}`,
        amount: "10.00",
        source_id: sourceId ?? "1",
        destination_id: destinationId ?? "2",
      },
    ],
  });
  return result.data;
}

export async function createTestCurrency(
  client: FireflyClient,
  code?: string
): Promise<CreatedCurrency> {
  const currencyCode = code ?? `T${Date.now().toString().slice(-5)}`;
  const result = await client.post<{ data: { id: string; attributes: Record<string, unknown> } }>("/currencies", {
    code: currencyCode,
    name: `Test Currency ${currencyCode}`,
    symbol: currencyCode.slice(-3),
    decimal_places: 2,
    enabled: false,
  });
  return { id: result.data.id, code: currencyCode, attributes: result.data.attributes };
}

export interface CreatedAttachment {
  id: string;
  attributes: Record<string, unknown>;
}

export async function createTestAttachment(
  client: FireflyClient,
  attachableType: string,
  attachableId: string,
  filename?: string
): Promise<CreatedAttachment> {
  const result = await client.post<SingleItemResponse>("/attachments", {
    filename: filename ?? `test-file-${Date.now()}.txt`,
    attachable_type: attachableType,
    attachable_id: attachableId,
    title: "Test Attachment",
    notes: "Created by automated tests",
  });
  return result.data;
}

export interface CleanupResources {
  accounts?: number[];
  transactions?: number[];
  categories?: number[];
  tags?: string[];
  budgets?: number[];
  attachments?: number[];
  piggyBanks?: number[];
  bills?: number[];
  recurrences?: number[];
  currencies?: string[];
}

export async function cleanup(
  client: FireflyClient,
  resources: CleanupResources
): Promise<void> {
  const errors: Error[] = [];

  // Delete attachments before their parent resources
  if (resources.attachments) {
    for (const id of resources.attachments) {
      try {
        await client.delete(`/attachments/${id}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  // Delete transactions before accounts (FK constraints)
  if (resources.transactions) {
    for (const id of resources.transactions) {
      try {
        await client.delete(`/transactions/${id}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  if (resources.categories) {
    for (const id of resources.categories) {
      try {
        await client.delete(`/categories/${id}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  if (resources.tags) {
    for (const tag of resources.tags) {
      try {
        await client.delete(`/tags/${encodeURIComponent(tag)}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  if (resources.budgets) {
    for (const id of resources.budgets) {
      try {
        await client.delete(`/budgets/${id}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  if (resources.piggyBanks) {
    for (const id of resources.piggyBanks) {
      try {
        await client.delete(`/piggy-banks/${id}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  if (resources.bills) {
    for (const id of resources.bills) {
      try {
        await client.delete(`/bills/${id}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  if (resources.recurrences) {
    for (const id of resources.recurrences) {
      try {
        await client.delete(`/recurrences/${id}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  if (resources.currencies) {
    for (const code of resources.currencies) {
      try {
        await client.delete(`/currencies/${encodeURIComponent(code)}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  if (resources.accounts) {
    for (const id of resources.accounts) {
      try {
        await client.delete(`/accounts/${id}`);
      } catch (e) {
        errors.push(e as Error);
      }
    }
  }

  if (errors.length > 0) {
    console.warn(`[cleanup] ${errors.length} error(s) during cleanup:`, errors);
  }
}

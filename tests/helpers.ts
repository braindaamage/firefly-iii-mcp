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

// ─── Cleanup ──────────────────────────────────────────────────────────────────

export interface CleanupResources {
  accounts?: number[];
  transactions?: number[];
  categories?: number[];
  tags?: string[];
}

export async function cleanup(
  client: FireflyClient,
  resources: CleanupResources
): Promise<void> {
  const errors: Error[] = [];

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

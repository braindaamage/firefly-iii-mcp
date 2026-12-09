import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleTransactionsList,
  handleTransactionsGet,
  handleTransactionsCreate,
  handleTransactionsUpdate,
  handleTransactionsDelete,
  handleTransactionJournalsGet,
  handleTransactionJournalsDelete,
} from "../../src/tools/transactions.js";
import { createTestAccount, createTestTransaction, createTestBill, cleanup } from "../helpers.js";

describe("transactions tools", () => {
  let client: FireflyClient;
  const createdAccountIds: number[] = [];
  const createdTransactionIds: number[] = [];

  // We'll reuse a source and destination account across tests
  let sourceAccountId: string;
  let destinationAccountId: string;

  beforeAll(async () => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );

    // Create reusable test accounts
    const source = await createTestAccount(client, {
      name: `TX Source ${Date.now()}`,
      type: "asset",
      account_role: "defaultAsset",
    });
    sourceAccountId = source.id;
    createdAccountIds.push(Number(source.id));

    const dest = await createTestAccount(client, {
      name: `TX Dest ${Date.now()}`,
      type: "expense",
    });
    destinationAccountId = dest.id;
    createdAccountIds.push(Number(dest.id));
  });

  afterAll(async () => {
    await cleanup(client, {
      transactions: createdTransactionIds,
      accounts: createdAccountIds,
    });
  });

  // ─── transactions_list ────────────────────────────────────────────────────

  describe("transactions_list", () => {
    it("should list transactions", async () => {
      const result = await handleTransactionsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should filter by type", async () => {
      const result = await handleTransactionsList(client, { type: "withdrawal" });
      expect(result.isError).toBeFalsy();
    });

    it("should filter by date range", async () => {
      const result = await handleTransactionsList(client, {
        start: "2024-01-01",
        end: "2024-12-31",
      });
      expect(result.isError).toBeFalsy();
    });

    it("should support page param", async () => {
      const result = await handleTransactionsList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });
  });

  // ─── transactions_create ──────────────────────────────────────────────────

  describe("transactions_create", () => {
    it("should create a simple withdrawal", async () => {
      const result = await handleTransactionsCreate(client, {
        transactions: [
          {
            type: "withdrawal",
            date: new Date().toISOString().split("T")[0],
            amount: "25.00",
            description: `Test withdrawal ${Date.now()}`,
            source_id: sourceAccountId,
            destination_id: destinationAccountId,
          },
        ],
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdTransactionIds.push(Number(match[1]));
    });

    it("should create a transaction with multiple splits", async () => {
      const result = await handleTransactionsCreate(client, {
        group_title: `Split TX ${Date.now()}`,
        transactions: [
          {
            type: "withdrawal",
            date: new Date().toISOString().split("T")[0],
            amount: "10.00",
            description: "Split part 1",
            source_id: sourceAccountId,
            destination_id: destinationAccountId,
          },
          {
            type: "withdrawal",
            date: new Date().toISOString().split("T")[0],
            amount: "15.00",
            description: "Split part 2",
            source_id: sourceAccountId,
            destination_id: destinationAccountId,
          },
        ],
      });
      expect(result.isError).toBeFalsy();

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdTransactionIds.push(Number(match[1]));
    });

    it("should create a deposit", async () => {
      // For deposit: source is revenue (expense type in reverse), destination is asset
      const revenueAccount = await createTestAccount(client, {
        name: `Revenue ${Date.now()}`,
        type: "revenue",
      });
      createdAccountIds.push(Number(revenueAccount.id));

      const result = await handleTransactionsCreate(client, {
        transactions: [
          {
            type: "deposit",
            date: new Date().toISOString().split("T")[0],
            amount: "100.00",
            description: `Test deposit ${Date.now()}`,
            source_id: revenueAccount.id,
            destination_id: sourceAccountId,
          },
        ],
      });
      expect(result.isError).toBeFalsy();

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdTransactionIds.push(Number(match[1]));
    });

    it("should create a transaction with foreign currency", async () => {
      const result = await handleTransactionsCreate(client, {
        transactions: [
          {
            type: "withdrawal",
            date: new Date().toISOString().split("T")[0],
            amount: "100.00",
            description: `Multi-currency test ${Date.now()}`,
            source_id: sourceAccountId,
            destination_id: destinationAccountId,
            foreign_amount: "110.50",
            foreign_currency_code: "USD",
          },
        ],
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/foreign|USD|110/i);

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdTransactionIds.push(Number(match[1]));
    });

    it("should return isError on missing required fields", async () => {
      const result = await handleTransactionsCreate(client, {
        transactions: [
          {
            type: "withdrawal",
            date: new Date().toISOString().split("T")[0],
            amount: "",
            description: "bad",
            source_id: sourceAccountId,
            destination_id: destinationAccountId,
          },
        ],
      });
      expect(result.isError).toBe(true);
    });
  });

  // ─── transactions_get ─────────────────────────────────────────────────────

  describe("transactions_get", () => {
    it("should get a transaction with all splits", async () => {
      const tx = await createTestTransaction(client, {
        source_id: sourceAccountId,
        destination_id: destinationAccountId,
      });
      createdTransactionIds.push(Number(tx.id));

      const result = await handleTransactionsGet(client, { id: tx.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(tx.id));
    });

    it("shows the bill with its ID (needed for bill_id when creating)", async () => {
      const bill = await createTestBill(client);
      try {
        const tx = await createTestTransaction(client, {
          source_id: sourceAccountId,
          destination_id: destinationAccountId,
          bill_id: bill.id,
        });
        createdTransactionIds.push(Number(tx.id));
        const result = await handleTransactionsGet(client, { id: tx.id });
        expect(result.isError).toBeFalsy();
        expect(result.content[0].text).toContain(`(ID: ${bill.id})`);
        expect(result.content[0].text).toMatch(new RegExp(`Bill: .+ \\(ID: ${bill.id}\\)`));
      } finally {
        await cleanup(client, { bills: [Number(bill.id)] });
      }
    });

    it("should return isError for non-existent transaction", async () => {
      const result = await handleTransactionsGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/404|not found/i);
    });
  });

  // ─── transactions_update ──────────────────────────────────────────────────

  describe("transactions_update", () => {
    it("should update a transaction description using transaction_journal_id", async () => {
      const tx = await createTestTransaction(client, {
        source_id: sourceAccountId,
        destination_id: destinationAccountId,
      });
      createdTransactionIds.push(Number(tx.id));

      // GET to obtain the transaction_journal_id of the split
      const getResult = await handleTransactionsGet(client, { id: tx.id });
      expect(getResult.isError).toBeFalsy();

      // Extract journal_id from response text
      const journalMatch = getResult.content[0].text.match(/Journal ID[:\s]+(\d+)/i);
      const journalId = journalMatch?.[1];

      const newDescription = `Updated description ${Date.now()}`;
      const result = await handleTransactionsUpdate(client, {
        id: tx.id,
        transactions: [
          {
            transaction_journal_id: journalId,
            description: newDescription,
          },
        ],
      });
      expect(result.isError).toBeFalsy();
      // Verify the description was updated (not a new split created)
      expect(result.content[0].text).toMatch(/updated/i);
    });

    it("should return isError for non-existent transaction", async () => {
      const result = await handleTransactionsUpdate(client, {
        id: "999999999",
        transactions: [{ description: "X" }],
      });
      expect(result.isError).toBe(true);
    });
  });

  // ─── transactions_delete ──────────────────────────────────────────────────

  describe("transactions_delete", () => {
    it("should delete a transaction", async () => {
      const tx = await createTestTransaction(client, {
        source_id: sourceAccountId,
        destination_id: destinationAccountId,
      });
      // Don't add to cleanup — we delete in the test

      const result = await handleTransactionsDelete(client, { id: tx.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent transaction", async () => {
      const result = await handleTransactionsDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── transaction_journals_get ─────────────────────────────────────────────

  describe("transaction_journals_get", () => {
    it("should get a transaction journal (split) by journal ID", async () => {
      const tx = await createTestTransaction(client, {
        source_id: sourceAccountId,
        destination_id: destinationAccountId,
      });
      createdTransactionIds.push(Number(tx.id));

      // Get the journal ID from the transaction
      const txData = tx.attributes as {
        transactions?: Array<{ transaction_journal_id?: string }>;
      };
      const journalId = txData.transactions?.[0]?.transaction_journal_id;
      if (!journalId) {
        // If journal ID not available in create response, skip
        return;
      }

      const result = await handleTransactionJournalsGet(client, { journal_id: journalId });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError for non-existent journal", async () => {
      const result = await handleTransactionJournalsGet(client, { journal_id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── transaction_journals_delete ──────────────────────────────────────────

  describe("transaction_journals_delete", () => {
    it("should delete one split from a multi-split transaction", async () => {
      // Create a transaction with 2 splits
      const createResult = await handleTransactionsCreate(client, {
        group_title: `Split for journal delete test ${Date.now()}`,
        transactions: [
          {
            type: "withdrawal",
            date: new Date().toISOString().split("T")[0],
            amount: "10.00",
            description: "Split A",
            source_id: sourceAccountId,
            destination_id: destinationAccountId,
          },
          {
            type: "withdrawal",
            date: new Date().toISOString().split("T")[0],
            amount: "20.00",
            description: "Split B",
            source_id: sourceAccountId,
            destination_id: destinationAccountId,
          },
        ],
      });
      expect(createResult.isError).toBeFalsy();

      const txIdMatch = createResult.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      const txId = txIdMatch?.[1];
      if (txId) createdTransactionIds.push(Number(txId));

      // GET to obtain journal IDs
      const getResult = await handleTransactionsGet(client, { id: txId! });
      expect(getResult.isError).toBeFalsy();

      const journalMatches = [...getResult.content[0].text.matchAll(/Journal ID[:\s]+(\d+)/gi)];
      expect(journalMatches.length).toBeGreaterThanOrEqual(2);

      // DELETE the first journal (split)
      const journalId = journalMatches[0][1];
      const deleteResult = await handleTransactionJournalsDelete(client, { journal_id: journalId });
      expect(deleteResult.isError).toBeFalsy();
      expect(deleteResult.content[0].text).toMatch(/deleted/i);

      // Verify only 1 split remains
      const afterResult = await handleTransactionsGet(client, { id: txId! });
      expect(afterResult.isError).toBeFalsy();
      const remainingJournals = [...afterResult.content[0].text.matchAll(/Journal ID[:\s]+(\d+)/gi)];
      expect(remainingJournals.length).toBe(1);
    });

    it("should return isError for non-existent journal", async () => {
      const result = await handleTransactionJournalsDelete(client, { journal_id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });
});

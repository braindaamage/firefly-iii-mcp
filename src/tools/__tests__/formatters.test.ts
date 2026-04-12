import { describe, it, expect } from "vitest";
import { formatTransactionSummary } from "../formatters.js";

describe("formatTransactionSummary", () => {
  it("includes created_at in summary when present", () => {
    const tx = {
      id: "42",
      attributes: {
        created_at: "2026-04-12T10:00:00Z",
        transactions: [
          {
            date: "2026-04-01",
            description: "Groceries",
            amount: "50.00",
            currency_code: "USD",
            currency_symbol: "$",
          },
        ],
      },
    };
    const result = formatTransactionSummary(tx, 1);
    expect(result).toContain("[created: 2026-04-12T10:00:00Z]");
  });

  it("omits created_at from summary when absent", () => {
    const tx = {
      id: "43",
      attributes: {
        transactions: [
          {
            date: "2026-04-01",
            description: "Coffee",
            amount: "3.50",
            currency_code: "USD",
            currency_symbol: "$",
          },
        ],
      },
    };
    const result = formatTransactionSummary(tx, 1);
    expect(result).not.toContain("[created:");
  });

  it("formats basic transaction summary without splits", () => {
    const tx = {
      id: "99",
      attributes: {
        transactions: [
          {
            date: "2026-03-15",
            description: "Salary",
            amount: "2000.00",
            currency_code: "EUR",
            currency_symbol: "€",
          },
        ],
      },
    };
    const result = formatTransactionSummary(tx, 3);
    expect(result).toBe("3. [ID: 99] 2026-03-15 — Salary — € 2000.00");
  });
});

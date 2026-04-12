import { describe, it, expect } from "vitest";
import { SearchTransactionsSchema } from "../search.js";

describe("SearchTransactionsSchema", () => {
  const description = SearchTransactionsSchema.shape.query.description ?? "";

  it("schema description includes created_at operators", () => {
    expect(description).toContain("created_at_before");
    expect(description).toContain("created_at_after");
    expect(description).toContain("created_at_on");
  });

  it("schema description includes updated_at operators", () => {
    expect(description).toContain("updated_at_before");
    expect(description).toContain("updated_at_after");
    expect(description).toContain("updated_at_on");
  });
});

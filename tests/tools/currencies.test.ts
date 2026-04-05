import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleCurrenciesList,
  handleCurrenciesGet,
  handleCurrenciesCreate,
  handleCurrenciesUpdate,
  handleCurrenciesDelete,
  handleCurrenciesEnable,
  handleCurrenciesDisable,
  handleCurrenciesSetPrimary,
  handleCurrenciesGetPrimary,
  handleExchangeRatesList,
  handleExchangeRatesGet,
  handleExchangeRatesCreate,
} from "../../src/tools/currencies.js";
import { createTestCurrency, cleanup } from "../helpers.js";

describe("currencies tools", () => {
  let client: FireflyClient;
  const createdCurrencyCodes: string[] = [];
  let originalPrimaryCode: string | null = null;

  beforeAll(async () => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );
    // Remember the current primary currency to restore it after tests
    const primaryResult = await handleCurrenciesGetPrimary(client, {});
    if (!primaryResult.isError) {
      const match = primaryResult.content[0].text.match(/\*\*Code:\*\*\s+(\w+)/i);
      originalPrimaryCode = match?.[1] ?? null;
    }
  });

  afterAll(async () => {
    // Restore primary currency if it was changed
    if (originalPrimaryCode) {
      await handleCurrenciesSetPrimary(client, { code: originalPrimaryCode }).catch(() => {});
    }
    await cleanup(client, { currencies: createdCurrencyCodes });
  });

  // ─── currencies_list ───────────────────────────────────────────────────────

  describe("currencies_list", () => {
    it("should list currencies", async () => {
      const result = await handleCurrenciesList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(typeof result.content[0].text).toBe("string");
    });

    it("should support page param", async () => {
      const result = await handleCurrenciesList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleCurrenciesList(badClient, {});
      expect(result.isError).toBe(true);
    });
  });

  // ─── currencies_get ────────────────────────────────────────────────────────

  describe("currencies_get", () => {
    it("should get a currency by code", async () => {
      const result = await handleCurrenciesGet(client, { code: "EUR" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/EUR/);
    });

    it("should return isError for non-existent currency", async () => {
      const result = await handleCurrenciesGet(client, { code: "ZZZ" });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/404|not found/i);
    });
  });

  // ─── currencies_create ────────────────────────────────────────────────────

  describe("currencies_create", () => {
    it("should create a currency", async () => {
      const code = `T${Date.now().toString().slice(-5)}`;
      createdCurrencyCodes.push(code);

      const result = await handleCurrenciesCreate(client, {
        code,
        name: `Test Currency ${code}`,
        symbol: `¤${code.slice(-2)}`,
        decimal_places: 2,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|code/i);
    });

    it("should return isError on duplicate code", async () => {
      const result = await handleCurrenciesCreate(client, {
        code: "EUR",
        name: "Duplicate Euro",
        symbol: "€",
        decimal_places: 2,
      });
      expect(result.isError).toBe(true);
    });
  });

  // ─── currencies_update ────────────────────────────────────────────────────

  describe("currencies_update", () => {
    it("should update a currency name", async () => {
      const currency = await createTestCurrency(client);
      createdCurrencyCodes.push(currency.code);

      const result = await handleCurrenciesUpdate(client, {
        code: currency.code,
        name: `Updated Currency ${Date.now()}`,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|code/i);
    });

    it("should return isError for non-existent currency", async () => {
      const result = await handleCurrenciesUpdate(client, { code: "ZZZ", name: "X" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── currencies_delete ────────────────────────────────────────────────────

  describe("currencies_delete", () => {
    it("should delete a currency", async () => {
      const currency = await createTestCurrency(client);
      // Don't push to cleanup — we're deleting it here

      const result = await handleCurrenciesDelete(client, { code: currency.code });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent currency", async () => {
      const result = await handleCurrenciesDelete(client, { code: "ZZZ" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── currencies_enable / currencies_disable ───────────────────────────────

  describe("currencies_enable", () => {
    it("should enable a currency", async () => {
      const currency = await createTestCurrency(client);
      createdCurrencyCodes.push(currency.code);

      const result = await handleCurrenciesEnable(client, { code: currency.code });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/enabled|code/i);
    });

    it("should return isError for non-existent currency", async () => {
      const result = await handleCurrenciesEnable(client, { code: "ZZZ" });
      expect(result.isError).toBe(true);
    });
  });

  describe("currencies_disable", () => {
    it("should disable a currency", async () => {
      const currency = await createTestCurrency(client);
      createdCurrencyCodes.push(currency.code);

      // Enable first, then disable
      await handleCurrenciesEnable(client, { code: currency.code });
      const result = await handleCurrenciesDisable(client, { code: currency.code });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/disabled|code/i);
    });

    it("should return isError for non-existent currency", async () => {
      const result = await handleCurrenciesDisable(client, { code: "ZZZ" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── currencies_get_primary ───────────────────────────────────────────────

  describe("currencies_get_primary", () => {
    it("should get the primary currency", async () => {
      const result = await handleCurrenciesGetPrimary(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
      expect(result.content[0].text).toMatch(/code/i);
    });
  });

  // ─── currencies_set_primary ───────────────────────────────────────────────

  describe("currencies_set_primary", () => {
    it("should set a currency as primary", async () => {
      // Use the current primary to avoid actually changing anything meaningful
      const primaryResult = await handleCurrenciesGetPrimary(client, {});
      expect(primaryResult.isError).toBeFalsy();
      const match = primaryResult.content[0].text.match(/\*\*Code:\*\*\s+(\w+)/i);
      const currentCode = match?.[1] ?? "EUR";

      const result = await handleCurrenciesSetPrimary(client, { code: currentCode });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/primary|default/i);
    });

    it("should return isError for non-existent currency", async () => {
      const result = await handleCurrenciesSetPrimary(client, { code: "ZZZ" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── exchange_rates_list ───────────────────────────────────────────────────

  describe("exchange_rates_list", () => {
    it("should list exchange rates", async () => {
      const result = await handleExchangeRatesList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support page param", async () => {
      const result = await handleExchangeRatesList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });
  });

  // ─── exchange_rates_get ────────────────────────────────────────────────────

  describe("exchange_rates_get", () => {
    it("should get exchange rate between two currencies", async () => {
      const result = await handleExchangeRatesGet(client, { from: "EUR", to: "USD" });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support date param", async () => {
      const result = await handleExchangeRatesGet(client, {
        from: "EUR",
        to: "USD",
        date: "2024-01-01",
      });
      expect(result.isError).toBeFalsy();
    });
  });

  // ─── exchange_rates_create ─────────────────────────────────────────────────

  describe("exchange_rates_create", () => {
    it("should create an exchange rate", async () => {
      const result = await handleExchangeRatesCreate(client, {
        from: "EUR",
        to: "USD",
        rate: 1.08,
        date: new Date().toISOString().split("T")[0],
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });
});

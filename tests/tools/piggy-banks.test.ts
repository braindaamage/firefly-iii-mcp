import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handlePiggyBanksList,
  handlePiggyBanksGet,
  handlePiggyBanksCreate,
  handlePiggyBanksUpdate,
  handlePiggyBanksDelete,
  handlePiggyBanksEvents,
} from "../../src/tools/piggy-banks.js";
import { createTestAccount, createTestPiggyBank, cleanup } from "../helpers.js";

describe("piggy banks tools", () => {
  let client: FireflyClient;
  let assetAccountId: string;
  const createdPiggyBankIds: number[] = [];
  const createdAccountIds: number[] = [];

  beforeAll(async () => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );
    // Piggy banks require an asset account
    const account = await createTestAccount(client, { name: `PB Test Account ${Date.now()}` });
    assetAccountId = account.id;
    createdAccountIds.push(Number(account.id));
  });

  afterAll(async () => {
    await cleanup(client, {
      piggyBanks: createdPiggyBankIds,
      accounts: createdAccountIds,
    });
  });

  // ─── piggy_banks_list ──────────────────────────────────────────────────────

  describe("piggy_banks_list", () => {
    it("should list piggy banks", async () => {
      const result = await handlePiggyBanksList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support page param", async () => {
      const result = await handlePiggyBanksList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handlePiggyBanksList(badClient, {});
      expect(result.isError).toBe(true);
    });
  });

  // ─── piggy_banks_get ───────────────────────────────────────────────────────

  describe("piggy_banks_get", () => {
    it("should get a piggy bank by ID", async () => {
      const pb = await createTestPiggyBank(client, assetAccountId);
      createdPiggyBankIds.push(Number(pb.id));

      const result = await handlePiggyBanksGet(client, { id: pb.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(pb.id));
    });

    it("should return isError for non-existent piggy bank", async () => {
      const result = await handlePiggyBanksGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/404|not found/i);
    });
  });

  // ─── piggy_banks_create ────────────────────────────────────────────────────

  describe("piggy_banks_create", () => {
    it("should create a piggy bank with required params", async () => {
      const result = await handlePiggyBanksCreate(client, {
        name: `Test PB ${Date.now()}`,
        account_id: assetAccountId,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdPiggyBankIds.push(Number(match[1]));
    });

    it("should create a piggy bank with optional params", async () => {
      const result = await handlePiggyBanksCreate(client, {
        name: `Full PB ${Date.now()}`,
        account_id: assetAccountId,
        target_amount: "1000.00",
        current_amount: "100.00",
        start_date: "2024-01-01",
        target_date: "2024-12-31",
        notes: "Saving up for something",
      });
      expect(result.isError).toBeFalsy();

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) createdPiggyBankIds.push(Number(match[1]));
    });

    it("should return isError on missing account_id", async () => {
      const result = await handlePiggyBanksCreate(client, {
        name: `Bad PB ${Date.now()}`,
        account_id: "999999999",
      });
      expect(result.isError).toBe(true);
    });
  });

  // ─── piggy_banks_update ────────────────────────────────────────────────────

  describe("piggy_banks_update", () => {
    it("should update a piggy bank name", async () => {
      const pb = await createTestPiggyBank(client, assetAccountId);
      createdPiggyBankIds.push(Number(pb.id));

      const result = await handlePiggyBanksUpdate(client, {
        id: pb.id,
        name: `Updated PB ${Date.now()}`,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent piggy bank", async () => {
      const result = await handlePiggyBanksUpdate(client, { id: "999999999", name: "X" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── piggy_banks_delete ────────────────────────────────────────────────────

  describe("piggy_banks_delete", () => {
    it("should delete a piggy bank", async () => {
      const pb = await createTestPiggyBank(client, assetAccountId);

      const result = await handlePiggyBanksDelete(client, { id: pb.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent piggy bank", async () => {
      const result = await handlePiggyBanksDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── piggy_banks_events ────────────────────────────────────────────────────

  describe("piggy_banks_events", () => {
    it("should list events for a piggy bank (empty is ok)", async () => {
      const pb = await createTestPiggyBank(client, assetAccountId);
      createdPiggyBankIds.push(Number(pb.id));

      const result = await handlePiggyBanksEvents(client, { id: pb.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support page param", async () => {
      const pb = await createTestPiggyBank(client, assetAccountId);
      createdPiggyBankIds.push(Number(pb.id));

      const result = await handlePiggyBanksEvents(client, { id: pb.id, page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError for non-existent piggy bank", async () => {
      const result = await handlePiggyBanksEvents(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });
});

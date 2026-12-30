import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import {
  createFireflyClient,
  readItems,
  writeItems,
  readConfig,
  writeConfig,
  defaultConfig,
  emptyItemsDoc,
  FireflyApiError,
  addMonthsClamped,
  lastBusinessDay,
} from "firefly-cashflow-engine";
import type { FireflyClient as EngineClient, Item, ProjectionResult, Row } from "firefly-cashflow-engine";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleProjectionGet,
  formatProjectionMarkdown,
  warningText,
  handleProjectionItemsList,
  handleProjectionItemsUpsert,
  handleProjectionItemsReplaceSeries,
  handleProjectionItemsMarkPaid,
  handleProjectionItemsDelete,
  handleProjectionItemsExport,
  handleProjectionConfigUpdate,
  handleProjectionScenariosList,
  handleProjectionScenarioCreate,
  handleProjectionScenarioRename,
  handleProjectionScenarioDelete,
  handleProjectionScenarioDiff,
  handleProjectionAnnotationsList,
  handleProjectionNoteSet,
  handleProjectionReminderUpsert,
  handleProjectionReminderDismiss,
  handleProjectionReminderDelete,
  reminderSlug,
  localToday,
  fetchWithTimeout,
  ProjectionItemsUpsertSchema,
  ProjectionItemsMarkPaidSchema,
  ProjectionConfigUpdateSchema,
  ProjectionConfigPatchSchema,
} from "../../src/tools/projection.js";
import type { ProjectionContext } from "../../src/tools/projection.js";
import { createTestAccount, createTestTransaction, cleanup } from "../helpers.js";

// Tests run against the LOCAL Firefly (.env.test), never production.
const ITEMS_PREF = "costExplorer.projectionItems";
const CONFIG_PREF = "costExplorer.cashflow";

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const TEXT = (r: { content: { type: string; text?: string }[] }): string => r.content[0]!.text ?? "";

describe("projection tools", () => {
  let ctx: ProjectionContext;
  let engine: EngineClient;
  let mcpClient: FireflyClient;
  let prevItems: unknown = null;
  let prevConfig: unknown = null;
  const createdTransactions: number[] = [];
  const createdAccounts: number[] = [];
  let sourceId = "";
  const today = localToday();

  async function rawPref(name: string): Promise<unknown> {
    try {
      const res = await engine.get<{ data: { attributes: { data: unknown } } }>(`/preferences/${name}`);
      return res.data.attributes.data;
    } catch (e) {
      if (e instanceof FireflyApiError && e.status === 404) return null;
      throw e;
    }
  }

  async function putRaw(name: string, data: unknown): Promise<void> {
    try {
      await engine.put(`/preferences/${name}`, { data });
    } catch (e) {
      if (e instanceof FireflyApiError && e.status === 404) {
        await engine.post("/preferences", { name, data });
        return;
      }
      throw e;
    }
  }

  /** Empties the items list and returns the new rev. */
  async function reset(): Promise<number> {
    const doc = await readItems(engine);
    const saved = await writeItems(engine, { ...emptyItemsDoc(), items: [] }, doc.rev);
    return saved.rev;
  }

  const rev = async () => (await readItems(engine)).rev;

  beforeAll(async () => {
    ctx = { baseUrl: process.env.FIREFLY_BASE_URL!, token: process.env.FIREFLY_API_TOKEN! };
    engine = createFireflyClient({ baseUrl: ctx.baseUrl, token: ctx.token });
    mcpClient = new FireflyClient(ctx.baseUrl, ctx.token);
    const account = await createTestAccount(mcpClient);
    createdAccounts.push(Number(account.id));
    sourceId = account.id;
    prevItems = await rawPref(ITEMS_PREF);
    prevConfig = await rawPref(CONFIG_PREF);
  });

  beforeEach(async () => {
    await reset();
    await writeConfig(engine, defaultConfig());
  });

  afterAll(async () => {
    await cleanup(mcpClient, { transactions: createdTransactions, accounts: createdAccounts });
    // Restore the two preferences. Firefly's API cannot delete a preference, so
    // if they did not exist before, leave neutral values (empty list / defaults).
    // updatedAt must be a non-empty string: Firefly turns "" into null and the engine rejects it.
    await putRaw(ITEMS_PREF, prevItems ?? { version: 1, rev: 0, updatedAt: new Date(0).toISOString(), items: [] });
    await putRaw(CONFIG_PREF, prevConfig ?? defaultConfig());
  });

  const payment = (over: Record<string, unknown> = {}) => ({
    id: "tax-m100-1",
    kind: "payment" as const,
    status: "fixed" as const,
    date: addDays(today, 10),
    amount: 100,
    currency: "EUR",
    description: "Cuota M100",
    ...over,
  });

  // ─── upsert ───────────────────────────────────────────────────────────────

  describe("projection_items_upsert", () => {
    it("saves the four item kinds and bumps the rev each time", async () => {
      let r = await rev();
      const items = [
        payment(),
        {
          id: "salary",
          kind: "income" as const,
          status: "fixed" as const,
          date: addDays(today, 20),
          amount: 2000,
          currency: "EUR",
          description: "Nómina",
          repeat: { every: "month" as const },
        },
        {
          id: "ov-food",
          kind: "categoryOverride" as const,
          status: "estimated" as const,
          category: "Comida",
          from: addDays(today, 40).slice(0, 7),
          amount: 300,
          currency: "EUR",
        },
        {
          id: "adj-netflix",
          kind: "billAdjustment" as const,
          status: "estimated" as const,
          billId: "1",
          from: addDays(today, 30),
          amount: 15,
        },
      ];
      for (const item of items) {
        const res = await handleProjectionItemsUpsert(ctx, { item: item as Item, expected_rev: r });
        expect(res.isError, TEXT(res)).toBeFalsy();
        expect(TEXT(res)).toContain(`Nuevo rev: ${r + 1}`);
        expect(TEXT(res)).toContain(`"id": "${item.id}"`);
        r += 1;
      }
      const doc = await readItems(engine);
      expect(doc.items.map((i) => i.id).sort()).toEqual(["adj-netflix", "ov-food", "salary", "tax-m100-1"]);
      expect(doc.items.every((i) => i.createdAt && i.updatedAt)).toBe(true);
    });

    it("replaces an item with the same id", async () => {
      let r = await rev();
      await handleProjectionItemsUpsert(ctx, { item: payment() as Item, expected_rev: r });
      r += 1;
      await handleProjectionItemsUpsert(ctx, { item: payment({ amount: 150 }) as Item, expected_rev: r });
      const doc = await readItems(engine);
      expect(doc.items).toHaveLength(1);
      expect((doc.items[0] as { amount: number }).amount).toBe(150);
    });

    it("returns a readable conflict error on a stale rev and does not write", async () => {
      const r = await rev();
      const res = await handleProjectionItemsUpsert(ctx, { item: payment() as Item, expected_rev: r + 5 });
      expect(res.isError).toBe(true);
      expect(TEXT(res)).toBe(
        `La lista cambió (rev actual ${r}). Vuelve a leer con projection_items_list y repite.`
      );
      expect(await rev()).toBe(r);
    });

    it("lists field and reason when the item is invalid", async () => {
      const res = await handleProjectionItemsUpsert(ctx, {
        item: payment({ status: "partial" }) as Item,
        expected_rev: await rev(),
      });
      expect(res.isError).toBe(true);
      expect(TEXT(res)).toContain("paidAmount");
    });

    it("schema rejects an invalid slug id", () => {
      expect(ProjectionItemsUpsertSchema.safeParse({ item: payment({ id: "Bad Id" }), expected_rev: 0 }).success).toBe(false);
    });

    describe("categoryOverride by budget (engine 0.19.0)", () => {
      const override = (over: Record<string, unknown>) => ({
        id: "ov-ropa",
        kind: "categoryOverride",
        status: "fixed",
        from: "2026-12",
        amount: 150,
        currency: "EUR",
        ...over,
      });
      const parse = (item: unknown) => ProjectionItemsUpsertSchema.safeParse({ item, expected_rev: 0 });

      it("schema accepts `budget` instead of `category`", () => {
        expect(parse(override({ budget: "Ropa" })).success).toBe(true);
        expect(parse(override({ category: "Ropa" })).success).toBe(true);
      });

      it("schema rejects `category` and `budget` together, or neither", () => {
        expect(parse(override({ category: "Ropa", budget: "Ropa" })).success).toBe(false);
        expect(parse(override({})).success).toBe(false);
      });

      it("stores the budget override, lists it and exports it", async () => {
        const res = await handleProjectionItemsUpsert(ctx, { item: override({ budget: "Ropa" }) as Item, expected_rev: await rev() });
        expect(res.isError, TEXT(res)).toBeFalsy();
        const list = TEXT(await handleProjectionItemsList(ctx, {}));
        expect(list).toContain("presupuesto Ropa");
        expect(list).not.toContain("undefined");
        expect(TEXT(await handleProjectionItemsExport(ctx, { format: "markdown" }))).toContain("Presupuesto Ropa");
      });

      it("config patch accepts budgetGroups and persists it", async () => {
        const res = await handleProjectionConfigUpdate(ctx, { patch: { budgetGroups: { Ropa: ["Zapatos", "Camisetas"] } } });
        expect(res.isError, TEXT(res)).toBeFalsy();
        expect((await readConfig(engine)).budgetGroups).toEqual({ Ropa: ["Zapatos", "Camisetas"] });
      });
    });
  });

  // ─── list ─────────────────────────────────────────────────────────────────

  describe("projection_items_list", () => {
    it("lists items with rev, filters and monthly totals", async () => {
      let r = await rev();
      const series = [1, 2, 3].map((n) =>
        payment({
          id: `m100-${n}`,
          date: addDays(today, 10 + 31 * n),
          series: { id: "m100", n, of: 3 },
          tax: { model: "100", period: "2025" },
        })
      );
      for (const s of [...series, payment({ id: "other", category: "Casa", amount: 7 })]) {
        await handleProjectionItemsUpsert(ctx, { item: s as Item, expected_rev: r });
        r += 1;
      }
      const all = TEXT(await handleProjectionItemsList(ctx, {}));
      expect(all).toContain(`rev: ${r}`);
      expect(all).toContain("m100-2");
      expect(all).toContain("m100 2/3");
      expect(all).toContain("| Mes | Moneda | Pagos | Ingresos |");

      const bySeries = TEXT(await handleProjectionItemsList(ctx, { series_id: "m100" }));
      expect(bySeries).toContain("3 de 4 items");
      expect(bySeries).not.toContain("| other |");

      const byCat = TEXT(await handleProjectionItemsList(ctx, { category: "Casa" }));
      expect(byCat).toContain("1 de 4 items");

      const byTax = TEXT(await handleProjectionItemsList(ctx, { tax_period: "2025" }));
      expect(byTax).toContain("3 de 4 items");

      const byDate = TEXT(await handleProjectionItemsList(ctx, { from: addDays(today, 10 + 31 * 2) }));
      expect(byDate).toContain("2 de 4 items");

      const byKind = TEXT(await handleProjectionItemsList(ctx, { kind: "income" }));
      expect(byKind).toContain("0 de 4 items");
    });

    it("filters repeating income by overlap of [date, until ?? infinity]", async () => {
      let r = await rev();
      const inc = (id: string, repeat: Record<string, unknown>) =>
        ({ id, kind: "income", status: "fixed", date: "2030-03-10", amount: 1000, currency: "EUR", description: id, repeat }) as Item;
      for (const i of [inc("inc-open", { every: "month" }), inc("inc-closed", { every: "month", until: "2030-06-10" })]) {
        await handleProjectionItemsUpsert(ctx, { item: i, expected_rev: r });
        r += 1;
      }
      const late = TEXT(await handleProjectionItemsList(ctx, { from: "2031-01-01", to: "2031-12-31" }));
      expect(late).toContain("1 de 2");
      expect(late).toContain("| inc-open |");
      expect(late).not.toContain("| inc-closed |");
      expect(TEXT(await handleProjectionItemsList(ctx, { from: "2030-05-01", to: "2030-05-31" }))).toContain("2 de 2");
      expect(TEXT(await handleProjectionItemsList(ctx, { to: "2030-02-28" }))).toContain("0 de 2");
    });

    it("compares category overrides by month", async () => {
      const r = await rev();
      await handleProjectionItemsUpsert(ctx, {
        item: {
          id: "ov",
          kind: "categoryOverride",
          status: "fixed",
          category: "Comida",
          from: "2030-03",
          to: "2030-05",
          amount: 100,
          currency: "EUR",
        } as Item,
        expected_rev: r,
      });
      expect(TEXT(await handleProjectionItemsList(ctx, { from: "2030-05-20", to: "2030-06-30" }))).toContain("1 de 1");
      expect(TEXT(await handleProjectionItemsList(ctx, { from: "2030-06-01" }))).toContain("0 de 1");
      expect(TEXT(await handleProjectionItemsList(ctx, { to: "2030-02-28" }))).toContain("0 de 1");
    });
  });

  describe("schedule (engine 0.1.6)", () => {
    it("lists the stretches and marks the applied stretch in projection_get", async () => {
      const [y, m] = today.split("-").map(Number);
      const mon = (k: number) => {
        const d = new Date(Date.UTC(y!, m! - 1 + k, 1));
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      };
      const r = await rev();
      const res = await handleProjectionItemsUpsert(ctx, {
        item: {
          id: "ov-sched",
          kind: "categoryOverride",
          status: "fixed",
          category: "Tramos prueba",
          from: mon(1),
          to: mon(3),
          amount: 10,
          currency: "EUR",
          schedule: [{ from: mon(2), amount: 25 }],
        } as Item,
        expected_rev: r,
      });
      expect(res.isError).toBeFalsy();
      expect(TEXT(await handleProjectionItemsList(ctx, {}))).toContain(`tramos: desde ${mon(2)} 25.00`);
      const md = TEXT(await handleProjectionGet(ctx, { months: 4, detail: "full", format: "markdown" }));
      expect(md).toContain(`[tramo ${mon(2)}]`);
    });
  });

  describe("cardInstallments (engine 0.8.0)", () => {
    it("upserts and lists a cardInstallments item with fee labels and date filter", async () => {
      const r = await rev();
      const res = await handleProjectionItemsUpsert(ctx, {
        item: {
          id: "cuotas-tv",
          kind: "cardInstallments",
          status: "fixed",
          cardAccountId: "7",
          description: "Televisor",
          firstMonth: "2099-03",
          count: 3,
          amount: 100,
          fee: 5,
          feeAlreadyCharged: true,
          operation: "purchase",
        } as Item,
        expected_rev: r,
      });
      expect(res.isError, TEXT(res)).toBeFalsy();
      const md = TEXT(await handleProjectionItemsList(ctx, { kind: "cardInstallments" }));
      expect(md).toContain("desde 2099-03 ×3");
      expect(md).toContain("100.00 + comisión 5.00 (comisión ya cobrada) (tarjeta)");
      expect(md).toContain("tarjeta 7 · Televisor");
      expect(TEXT(await handleProjectionItemsList(ctx, { from: "2099-05-10", to: "2099-06-01" }))).toContain("cuotas-tv");
      expect(TEXT(await handleProjectionItemsList(ctx, { from: "2099-06-01" }))).not.toContain("cuotas-tv");
      expect(TEXT(await handleProjectionItemsList(ctx, { to: "2099-02-28" }))).not.toContain("cuotas-tv");
    });

    it("round-trips card installmentFees in the config", async () => {
      const accounts = {
        incomeAccountId: "1",
        fundAccountId: "2",
        defaultAccountId: "1",
        cards: [
          {
            accountId: "3",
            cutDay: 20,
            payDay: 5,
            fromAccountId: "1",
            rule: "statement" as const,
            installmentFees: { purchase: [{ count: 6, pct: 1.5, minFee: 2 }], cash: [{ count: 12, pct: 3 }] },
          },
        ],
      };
      const res = await handleProjectionConfigUpdate(ctx, { patch: { accounts } });
      expect(res.isError, TEXT(res)).toBeFalsy();
      expect((await readConfig(engine)).accounts.cards[0]!.installmentFees).toEqual(accounts.cards[0]!.installmentFees);
    });
  });

  // ─── replace_series ───────────────────────────────────────────────────────

  describe("projection_items_replace_series", () => {
    it("replaces the whole series and reports removed/added", async () => {
      let r = await rev();
      for (const n of [1, 2]) {
        await handleProjectionItemsUpsert(ctx, {
          item: payment({ id: `s-${n}`, series: { id: "s", n, of: 2 } }) as Item,
          expected_rev: r,
        });
        r += 1;
      }
      const fresh = [1, 2, 3].map((n) => payment({ id: `new-${n}`, series: { id: "s", n, of: 3 } }) as Item);
      const res = await handleProjectionItemsReplaceSeries(ctx, { series_id: "s", items: fresh, expected_rev: r });
      expect(res.isError, TEXT(res)).toBeFalsy();
      expect(TEXT(res)).toContain("quitados 2, añadidos 3");
      expect(TEXT(res)).toContain(`Nuevo rev: ${r + 1}`);
      const doc = await readItems(engine);
      expect(doc.items.map((i) => i.id)).toEqual(["new-1", "new-2", "new-3"]);
    });

    it("rejects items outside the series", async () => {
      const res = await handleProjectionItemsReplaceSeries(ctx, {
        series_id: "s",
        items: [payment({ id: "x", series: { id: "other", n: 1, of: 1 } }) as Item],
        expected_rev: await rev(),
      });
      expect(res.isError).toBe(true);
      expect(TEXT(res)).toContain("series.id");
    });
  });

  // ─── mark_paid ────────────────────────────────────────────────────────────

  describe("projection_items_mark_paid", () => {
    it("marks as paid with a real journal and as partial with paid_amount", async () => {
      const tx = await createTestTransaction(mcpClient, { amount: "100.00", description: "Pago M100 test", source_id: sourceId, source_name: undefined });
      createdTransactions.push(Number(tx.id));
      const journalId = String(
        (tx.attributes as { transactions: { transaction_journal_id: string }[] }).transactions[0]!.transaction_journal_id
      );
      let r = await rev();
      await handleProjectionItemsUpsert(ctx, { item: payment() as Item, expected_rev: r });
      r += 1;
      await handleProjectionItemsUpsert(ctx, { item: payment({ id: "other-pay" }) as Item, expected_rev: r });
      r += 1;

      const res = await handleProjectionItemsMarkPaid(ctx, { id: "tax-m100-1", journal_ids: [journalId], expected_rev: r });
      expect(res.isError, TEXT(res)).toBeFalsy();
      let doc = await readItems(engine);
      const paid = doc.items.find((i) => i.id === "tax-m100-1") as { status: string; paidJournals: string[] };
      expect(paid.status).toBe("paid");
      expect(paid.paidJournals).toEqual([journalId]);

      const part = await handleProjectionItemsMarkPaid(ctx, {
        id: "other-pay",
        journal_ids: [journalId],
        paid_amount: 40,
        expected_rev: r + 1,
      });
      expect(part.isError, TEXT(part)).toBeFalsy();
      doc = await readItems(engine);
      const partial = doc.items.find((i) => i.id === "other-pay") as { status: string; paidAmount: number };
      expect(partial.status).toBe("partial");
      expect(partial.paidAmount).toBe(40);
    });

    it("paid_amount adds up across calls, links journals without duplicates and overpaying marks paid", async () => {
      const mk = async (amount: string) => {
        const tx = await createTestTransaction(mcpClient, { amount, description: "Pago acumulado", source_id: sourceId, source_name: undefined });
        createdTransactions.push(Number(tx.id));
        return String(
          (tx.attributes as { transactions: { transaction_journal_id: string }[] }).transactions[0]!.transaction_journal_id
        );
      };
      const j1 = await mk("30.00");
      const j2 = await mk("30.00");
      const j3 = await mk("80.00");
      let r = await rev();
      await handleProjectionItemsUpsert(ctx, { item: payment({ id: "acc" }) as Item, expected_rev: r });
      r += 1;
      type P = { status: string; paidAmount?: number; paidJournals: string[] };
      const get = async () => (await readItems(engine)).items.find((i) => i.id === "acc") as unknown as P;

      let res = await handleProjectionItemsMarkPaid(ctx, { id: "acc", journal_ids: [j1], paid_amount: 30, expected_rev: r });
      expect(res.isError, TEXT(res)).toBeFalsy();
      r += 1;
      expect(await get()).toMatchObject({ status: "partial", paidAmount: 30, paidJournals: [j1] });

      res = await handleProjectionItemsMarkPaid(ctx, { id: "acc", journal_ids: [j1, j2], paid_amount: 30, expected_rev: r });
      expect(res.isError, TEXT(res)).toBeFalsy();
      r += 1;
      expect(await get()).toMatchObject({ status: "partial", paidAmount: 60, paidJournals: [j1, j2] });

      res = await handleProjectionItemsMarkPaid(ctx, { id: "acc", journal_ids: [j3], paid_amount: 80, expected_rev: r });
      expect(res.isError, TEXT(res)).toBeFalsy();
      const done = await get();
      expect(done.status).toBe("paid");
      expect(done.paidAmount).toBeUndefined();
      expect(done.paidJournals).toEqual([j1, j2, j3]);
    });

    it("fails clearly when the journal does not exist and does not write", async () => {
      const r = await rev();
      await handleProjectionItemsUpsert(ctx, { item: payment() as Item, expected_rev: r });
      const res = await handleProjectionItemsMarkPaid(ctx, {
        id: "tax-m100-1",
        journal_ids: ["99999999"],
        expected_rev: r + 1,
      });
      expect(res.isError).toBe(true);
      expect(TEXT(res)).toContain("99999999");
      expect(TEXT(res)).toContain("no existe");
      expect(await rev()).toBe(r + 1);
    });

    it("fails for an unknown item", async () => {
      const tx = await createTestTransaction(mcpClient, { amount: "5.00", source_id: sourceId, source_name: undefined });
      createdTransactions.push(Number(tx.id));
      const jid = String(
        (tx.attributes as { transactions: { transaction_journal_id: string }[] }).transactions[0]!.transaction_journal_id
      );
      const res = await handleProjectionItemsMarkPaid(ctx, { id: "nope", journal_ids: [jid], expected_rev: await rev() });
      expect(res.isError).toBe(true);
      expect(TEXT(res)).toContain("nope");
    });

    it("schema requires at least one numeric journal id", () => {
      expect(ProjectionItemsMarkPaidSchema.safeParse({ id: "a", journal_ids: [], expected_rev: 0 }).success).toBe(false);
      expect(ProjectionItemsMarkPaidSchema.safeParse({ id: "a", journal_ids: ["x"], expected_rev: 0 }).success).toBe(false);
      expect(ProjectionItemsMarkPaidSchema.safeParse({ id: "a", journal_ids: ["12"], expected_rev: 0 }).success).toBe(true);
    });
  });

  // ─── transfer ─────────────────────────────────────────────────────────────

  describe("transfer items (engine 0.20.0)", () => {
    let savings = "";
    let checking = "";
    let card = "";
    let inactive = "";
    let expense = "";

    beforeAll(async () => {
      const mk = async (name: string, over: Record<string, unknown> = {}) => {
        const a = await createTestAccount(mcpClient, { name: `${name} ${Date.now()}`, ...over });
        createdAccounts.push(Number(a.id));
        return a.id;
      };
      savings = await mk("Transfer savings", { account_role: "savingAsset" });
      checking = await mk("Transfer checking");
      card = await mk("Transfer card", { account_role: "ccAsset", credit_card_type: "monthlyFull", monthly_payment_date: today });
      inactive = await mk("Transfer inactive", { active: false });
      expense = await mk("Transfer expense", { type: "expense", account_role: undefined });
    });

    const transfer = (over: Record<string, unknown> = {}) =>
      ({
        id: "move-1",
        kind: "transfer",
        status: "fixed",
        date: addDays(today, 10),
        amount: 250,
        currency: "EUR",
        description: "Ahorro a corriente",
        sourceAccountId: savings,
        destinationAccountId: checking,
        ...over,
      }) as Item;

    const upsert = async (item: Item) => {
      const res = await handleProjectionItemsUpsert(ctx, { item, expected_rev: await rev() });
      expect(res.isError, TEXT(res)).toBeFalsy();
      return res;
    };

    const journal = async (over: Record<string, unknown>) => {
      const tx = await createTestTransaction(mcpClient, {
        type: "transfer",
        source_name: undefined,
        destination_name: undefined,
        source_id: savings,
        destination_id: checking,
        ...over,
      });
      createdTransactions.push(Number(tx.id));
      return String((tx.attributes as { transactions: { transaction_journal_id: string }[] }).transactions[0]!.transaction_journal_id);
    };

    const stored = async (id = "move-1") =>
      (await readItems(engine)).items.find((i) => i.id === id) as unknown as { status: string; paidAmount?: number; paidJournals?: string[] };

    it("upsert saves a transfer between two own asset accounts", async () => {
      const res = await upsert(transfer());
      expect(TEXT(res)).toContain(`"destinationAccountId": "${checking}"`);
      expect((await readItems(engine)).items.map((i) => i.kind)).toEqual(["transfer"]);
    });

    it("upsert rejects accounts that cannot take part and does not write", async () => {
      const r = await rev();
      const cases: [Record<string, unknown>, string][] = [
        [{ sourceAccountId: "99999999" }, "la cuenta de origen 99999999 no existe"],
        [{ destinationAccountId: expense }, "no es una cuenta de activo"],
        [{ destinationAccountId: inactive }, "está inactiva"],
        [{ destinationAccountId: card }, "es una tarjeta"],
        [{ destinationAccountId: savings }, "deben ser distintas"],
      ];
      for (const [over, message] of cases) {
        const res = await handleProjectionItemsUpsert(ctx, { item: transfer(over), expected_rev: r });
        expect(res.isError, message).toBe(true);
        expect(TEXT(res)).toContain(message);
        expect(TEXT(res)).toContain("No se escribió nada");
      }
      // A configured card is a card too, whatever its Firefly role.
      await writeConfig(engine, {
        ...defaultConfig(),
        accounts: {
          ...defaultConfig().accounts,
          cards: [{ accountId: checking, cutDay: 20, payDay: 5, fromAccountId: savings, rule: "statement", paymentOverrides: [] }],
        },
      });
      const res = await handleProjectionItemsUpsert(ctx, { item: transfer(), expected_rev: r });
      expect(TEXT(res)).toContain("es una tarjeta");
      await writeConfig(engine, { ...defaultConfig(), excludedAccountIds: [savings] });
      const excluded = await handleProjectionItemsUpsert(ctx, { item: transfer(), expected_rev: r });
      expect(TEXT(excluded)).toContain("está excluida del saldo");
      expect(await rev()).toBe(r);
    });

    it("list shows source → destination, filters by kind and keeps transfers out of the totals", async () => {
      await upsert(payment() as Item);
      await upsert(transfer());
      const all = TEXT(await handleProjectionItemsList(ctx, {}));
      expect(all).toContain(`Ahorro a corriente (cuenta ${savings} → ${checking})`);
      const month = addDays(today, 10).slice(0, 7);
      expect(all).toContain(`| ${month} | EUR | 100.00 | 0.00 |`);

      const only = TEXT(await handleProjectionItemsList(ctx, { kind: "transfer" }));
      expect(only).toContain("1 de 2 items");
      expect(only).toContain(`| move-1 | transfer | ${addDays(today, 10)} | 250.00 EUR | fixed |`);
      expect(only).not.toContain("Totales por mes");
      expect(TEXT(await handleProjectionItemsList(ctx, { kind: "transfer", from: addDays(today, 11) }))).toContain("0 de 2 items");

      const md = TEXT(await handleProjectionItemsExport(ctx, { format: "markdown" }));
      expect(md).toContain("Transferencias programadas");
      expect(md).toContain("Ahorro a corriente");
    });

    it("projection_get lists it as «programada» without changing totals, and translates its warnings", async () => {
      const get = async () => JSON.parse(TEXT(await handleProjectionGet(ctx, { months: 2, format: "json" }))) as ProjectionResult;
      const before = await get();
      await upsert(transfer({ date: addDays(today, -3) }));
      const after = await get();
      expect(after.net).toEqual(before.net);
      expect(after.balance).toEqual(before.balance);
      expect(after.accountBalances.transfers.filter((t) => t.reason === "scheduled").map((t) => t.itemId)).toEqual(["move-1"]);

      const md = TEXT(await handleProjectionGet(ctx, { months: 2 }));
      expect(md).toMatch(/\| Transfer savings \d+ \| Transfer checking \d+ \| 250\.00 \| programada \|/);
      expect(md).toMatch(/\[overdueTransfer\].*was due on \d{4}-\d\d-\d\d/);
      expect(md).toMatch(/\[transferShort\].*Transfer savings \d+ is short 250\.00/);
    });

    it("what-if, scenarios and diff handle transfers, and an unusable account only warns there", async () => {
      const whatIf = TEXT(await handleProjectionGet(ctx, { months: 2, scenario_items: [transfer({ destinationAccountId: card })] }));
      expect(whatIf).toMatch(/\[invalidTransfer\].*is ignored: destination account .* is a card/);

      await upsert(transfer());
      const without = TEXT(await handleProjectionGet(ctx, { months: 2, scenario_remove_ids: ["move-1"] }));
      expect(without).not.toContain("programada |");

      const created = await handleProjectionScenarioCreate(ctx, { name: "Escenario transfer", from: "base" });
      const id = TEXT(created).match(/Escenario creado: ([a-z0-9-]+) /)![1]!;
      try {
        const rev0 = Number(TEXT(await handleProjectionItemsList(ctx, { scenario: id })).match(/rev: (\d+)/)![1]);
        const bad = await handleProjectionItemsUpsert(ctx, { scenario: id, item: transfer({ destinationAccountId: card }), expected_rev: rev0 });
        expect(TEXT(bad)).toContain("es una tarjeta");
        const ok = await handleProjectionItemsUpsert(ctx, { scenario: id, item: transfer({ amount: 300 }), expected_rev: rev0 });
        expect(ok.isError, TEXT(ok)).toBeFalsy();
        expect(TEXT(await handleProjectionScenarioDiff(ctx, { id }))).toContain("| move-1 | transfer |");
      } finally {
        await handleProjectionScenarioDelete(ctx, { id });
      }
    });

    it("mark_paid links a transfer between the same accounts whatever the amount, ignoring paid_amount", async () => {
      await upsert(transfer());
      const j = await journal({ amount: "200.00" });
      const res = await handleProjectionItemsMarkPaid(ctx, { id: "move-1", journal_ids: [j], paid_amount: 10, expected_rev: await rev() });
      expect(res.isError, TEXT(res)).toBeFalsy();
      expect(await stored()).toMatchObject({ status: "paid", paidJournals: [j] });
      expect((await stored()).paidAmount).toBeUndefined();
    });

    it("mark_paid rejects journals that are not that transfer and does not write", async () => {
      await upsert(transfer());
      const good = await journal({ amount: "250.00" });
      const reversed = await journal({ source_id: checking, destination_id: savings });
      const other = await journal({ destination_id: sourceId });
      const spend = await journal({ type: "withdrawal", destination_id: undefined, destination_name: "Test Destination" });
      const r = await rev();
      const cases: [string[], string][] = [
        [[spend], `el journal ${spend} no es una transferencia (es withdrawal)`],
        [[reversed], `el journal ${reversed} va de la cuenta ${checking} a la ${savings}`],
        [[good, other], `el journal ${other} va de la cuenta ${savings} a la ${sourceId}`],
      ];
      for (const [journal_ids, message] of cases) {
        const res = await handleProjectionItemsMarkPaid(ctx, { id: "move-1", journal_ids, expected_rev: r });
        expect(res.isError, message).toBe(true);
        expect(TEXT(res)).toContain(message);
      }
      expect(await rev()).toBe(r);
      expect((await stored()).status).toBe("fixed");
    });

    describe("repeating and automatic transfers (engine 0.21.0)", () => {
      // First occurrence today, then monthly.
      const month = (k = 0) => addMonthsClamped(today, k).slice(0, 7);
      const series = (over: Record<string, unknown> = {}) =>
        transfer({ date: today, repeat: { every: "month" }, description: "Traspaso mensual", ...over });
      const full = async () =>
        (await readItems(engine)).items.find((i) => i.id === "move-1") as unknown as Record<string, unknown>;
      const mark = async (journal_ids: string[], over: Record<string, unknown> = {}) =>
        handleProjectionItemsMarkPaid(ctx, { id: "move-1", journal_ids, expected_rev: await rev(), ...over });
      const list = async (params: Record<string, unknown> = {}) =>
        TEXT(await handleProjectionItemsList(ctx, { kind: "transfer", ...params }));

      it("mark_paid deduces the occurrence from the journal date and keeps the status", async () => {
        await upsert(series());
        const j = await journal({ amount: "250.00", date: today });
        const res = await mark([j]);
        expect(res.isError, TEXT(res)).toBeFalsy();
        expect(TEXT(res)).toContain(`Item marcado (ocurrencia ${month()} hecha)`);
        expect(await full()).toMatchObject({
          status: "fixed",
          paidOccurrences: [{ month: month(), journals: [j] }],
          paidJournals: [j],
        });
        // Repeating the call without occurrence must not mark a neighbouring month.
        const r = await rev();
        const again = await mark([j]);
        expect(TEXT(again)).toContain(`El journal ${j} ya está vinculado a la ocurrencia ${month()}`);
        expect(await rev()).toBe(r);
      });

      it("mark_paid takes an explicit occurrence over the journal date", async () => {
        await upsert(series());
        const j = await journal({ amount: "250.00", date: today });
        const res = await mark([j], { occurrence: month(3) });
        expect(res.isError, TEXT(res)).toBeFalsy();
        expect((await full()).paidOccurrences).toEqual([{ month: month(3), journals: [j] }]);
        // One journal makes one occurrence: not a second month; the same one again changes nothing.
        const other = await mark([j], { occurrence: month(2) });
        expect(TEXT(other)).toContain(`El journal ${j} ya está vinculado a la ocurrencia ${month(3)}`);
        expect((await mark([j], { occurrence: month(3) })).isError).toBeFalsy();
        expect((await full()).paidOccurrences).toEqual([{ month: month(3), journals: [j] }]);
      });

      it("mark_paid does not write when the occurrence cannot be told or does not exist", async () => {
        await upsert(series());
        const now = await journal({ amount: "250.00", date: today });
        const next = await journal({ amount: "250.00", date: addDays(today, 30) });
        const old = await journal({ amount: "250.00", date: addDays(today, -60) });
        const reversed = await journal({ source_id: checking, destination_id: savings });
        const r = await rev();
        const cases: [string[], Record<string, unknown>, string][] = [
          [[old], {}, "No hay ninguna ocurrencia pendiente"],
          [[now, next], {}, "ocurrencias distintas"],
          [[now], { occurrence: month(-2) }, `no tiene ninguna ocurrencia en ${month(-2)}`],
          [[reversed], { occurrence: month() }, "va de la cuenta"],
        ];
        for (const [ids, over, message] of cases) {
          const res = await mark(ids, over);
          expect(res.isError, message).toBe(true);
          expect(TEXT(res)).toContain(message);
        }
        expect(await rev()).toBe(r);
        expect((await full()).paidOccurrences).toBeUndefined();
      });

      it("mark_paid rejects occurrence on anything that is not a repeating transfer", async () => {
        await upsert(transfer());
        await upsert(payment() as Item);
        const j = await journal({ amount: "250.00", date: today });
        const r = await rev();
        for (const id of ["move-1", "tax-m100-1"]) {
          const res = await handleProjectionItemsMarkPaid(ctx, { id, journal_ids: [j], occurrence: month(), expected_rev: r });
          expect(TEXT(res)).toContain("occurrence solo se usa en una transferencia repetida");
        }
        expect(await rev()).toBe(r);
        expect(ProjectionItemsMarkPaidSchema.safeParse({ id: "a", journal_ids: ["1"], occurrence: "2030-13", expected_rev: 0 }).success).toBe(false);
      });

      it("upsert keeps the stored done months unless the call brings them", async () => {
        const done = [{ month: month(), journals: ["111"] }];
        await upsert(series({ paidOccurrences: done, paidJournals: ["111"] }));
        const kept = await upsert(series({ amount: 300 }));
        expect(TEXT(kept)).toContain("Se conservaron las marcas guardadas (paidOccurrences, paidJournals)");
        expect(await full()).toMatchObject({ amount: 300, paidOccurrences: done, paidJournals: ["111"] });

        const own = [{ month: month(1), journals: ["222"] }];
        const replaced = await upsert(series({ paidOccurrences: own, paidJournals: ["222"] }));
        expect(TEXT(replaced)).not.toContain("Se conservaron");
        expect(await full()).toMatchObject({ paidOccurrences: own, paidJournals: ["222"] });

        const r = await rev();
        const single = await handleProjectionItemsUpsert(ctx, { item: transfer(), expected_rev: r });
        expect(single.isError).toBe(true);
        expect(TEXT(single)).toContain("no es válido al conservar las marcas guardadas");
        expect(TEXT(single)).toContain("paidOccurrences requires repeat");
        expect(await rev()).toBe(r);

        await upsert(transfer({ paidOccurrences: [], paidJournals: [] }));
        expect(await full()).not.toHaveProperty("paidOccurrences");
        expect(await full()).not.toHaveProperty("repeat");
      });

      it("upsert keeps them in a scenario too, including the months done in Base", async () => {
        await upsert(series({ paidOccurrences: [{ month: month(), journals: ["111"] }] }));
        const created = await handleProjectionScenarioCreate(ctx, { name: "Escenario serie", from: "base" });
        const id = TEXT(created).match(/Escenario creado: ([a-z0-9-]+) /)![1]!;
        try {
          const rev0 = Number(TEXT(await handleProjectionItemsList(ctx, { scenario: id })).match(/rev: (\d+)/)![1]);
          const res = await handleProjectionItemsUpsert(ctx, { scenario: id, item: series({ amount: 400 }), expected_rev: rev0 });
          expect(res.isError, TEXT(res)).toBeFalsy();
          expect(TEXT(res)).toContain(`"month": "${month()}"`);
          expect(TEXT(await handleProjectionScenarioDiff(ctx, { id }))).toContain(`hechas: ${month()}`);
          // Not copied: when Base unmarks the month, the scenario does too.
          await upsert(series({ paidOccurrences: [], paidJournals: [] }));
          expect(TEXT(await handleProjectionItemsList(ctx, { scenario: id }))).not.toContain("hechas:");
        } finally {
          await handleProjectionScenarioDelete(ctx, { id });
        }
      });

      it("list shows repetition, schedule, done months, the next pending one and automatic amounts", async () => {
        await upsert(
          series({
            repeat: { every: "month", until: addMonthsClamped(today, 12) },
            schedule: [{ from: month(2), amount: 300 }],
            paidOccurrences: [{ month: month(), journals: ["111"] }],
          })
        );
        await upsert(series({ id: "move-2", amount: 777, auto: { mode: "cover", keep: 50 } }));
        await upsert(series({ id: "move-3", amount: 888, auto: { mode: "sweep" } }));
        const out = await list();
        expect(out).toContain(
          `| ${today} (cada month hasta ${addMonthsClamped(today, 12)}) · hechas: ${month()} · siguiente pendiente: ${addMonthsClamped(today, 1)} | 250.00 EUR · tramos: desde ${month(2)} 300.00 |`
        );
        expect(out).toContain("auto: lo que falte (dejar 50.00) EUR");
        expect(out).toContain("auto: lo que sobre EUR");
        expect(out).not.toContain("777");
        expect(out).not.toContain("888");
      });

      it("list summarises a long history of done months", async () => {
        const start = addMonthsClamped(today, -8);
        const done = Array.from({ length: 8 }, (_, k) => ({ month: month(k - 8), journals: [] }));
        await upsert(series({ date: start, paidOccurrences: done }));
        expect(await list()).toContain(`hechas: 2 anteriores, ${done.slice(2).map((o) => o.month).join(", ")} · siguiente`);
      });

      it("list places the next occurrence with the configured holidays", async () => {
        const next = month(1);
        const holiday = lastBusinessDay(next);
        await writeConfig(engine, { ...defaultConfig(), holidays: [holiday] });
        await upsert(series({ date: `${next}-01`, repeat: { every: "month", day: "lastBusinessDay" } }));
        expect(await list()).toContain(`siguiente pendiente: ${lastBusinessDay(next, [holiday])}`);
      });

      it("date filters treat a repeating transfer as a range", async () => {
        await upsert(series());
        expect(await list({ from: addDays(today, 100) })).toContain("1 de 1 items");
        expect(await list({ to: addDays(today, -1) })).toContain("0 de 1 items");
        await upsert(series({ repeat: { every: "month", until: addDays(today, 40) } }));
        expect(await list({ from: addDays(today, 100) })).toContain("0 de 1 items");
      });

      it("projection_get marks the automatic ones", async () => {
        await upsert(series());
        await upsert(series({ id: "move-2", auto: { mode: "cover", keep: 100000 } }));
        const md = TEXT(await handleProjectionGet(ctx, { months: 2 }));
        expect(md).toContain("| programada |");
        expect(md).toContain("| programada (auto) |");
      });

      it("projection_get says how many scheduled transfers are left out of the table", async () => {
        const items = Array.from({ length: 35 }, (_, k) => transfer({ id: `many-${k}`, amount: 1 }));
        const md = TEXT(await handleProjectionGet(ctx, { months: 2, scenario_items: items }));
        expect(md).toMatch(/\(\d+ transferencias más no mostradas, \d+ de ellas programadas; ver format=json\)/);
      });
    });
  });

  // ─── delete ───────────────────────────────────────────────────────────────

  describe("projection_items_delete", () => {
    async function seed(): Promise<number> {
      let r = await rev();
      for (const n of [1, 2]) {
        await handleProjectionItemsUpsert(ctx, {
          item: payment({ id: `d-${n}`, series: { id: "d", n, of: 2 } }) as Item,
          expected_rev: r,
        });
        r += 1;
      }
      await handleProjectionItemsUpsert(ctx, { item: payment({ id: "solo" }) as Item, expected_rev: r });
      return r + 1;
    }

    it("deletes by id", async () => {
      const r = await seed();
      const res = await handleProjectionItemsDelete(ctx, { id: "solo", expected_rev: r });
      expect(res.isError, TEXT(res)).toBeFalsy();
      expect(TEXT(res)).toContain("Borrados 1");
      expect((await readItems(engine)).items.map((i) => i.id)).toEqual(["d-1", "d-2"]);
    });

    it("deletes by series", async () => {
      const r = await seed();
      const res = await handleProjectionItemsDelete(ctx, { series_id: "d", expected_rev: r });
      expect(TEXT(res)).toContain("Borrados 2");
      expect((await readItems(engine)).items.map((i) => i.id)).toEqual(["solo"]);
    });

    it("requires exactly one of id or series_id", async () => {
      const r = await rev();
      expect((await handleProjectionItemsDelete(ctx, { expected_rev: r })).isError).toBe(true);
      expect((await handleProjectionItemsDelete(ctx, { id: "a", series_id: "b", expected_rev: r })).isError).toBe(true);
      expect(await rev()).toBe(r);
    });

    it("unknown id or series: clear error and the rev does not change", async () => {
      const r = await seed();
      const byId = await handleProjectionItemsDelete(ctx, { id: "ghost", expected_rev: r });
      expect(byId.isError).toBe(true);
      expect(TEXT(byId)).toContain("ghost");
      const bySeries = await handleProjectionItemsDelete(ctx, { series_id: "no-series", expected_rev: r });
      expect(bySeries.isError).toBe(true);
      expect(TEXT(bySeries)).toContain("no-series");
      expect(await rev()).toBe(r);
      expect((await readItems(engine)).items).toHaveLength(3);
    });

    it("fails on unknown id and on stale rev", async () => {
      const r = await seed();
      const unknown = await handleProjectionItemsDelete(ctx, { id: "ghost", expected_rev: r });
      expect(unknown.isError).toBe(true);
      expect(TEXT(unknown)).toContain("ghost");
      const stale = await handleProjectionItemsDelete(ctx, { id: "solo", expected_rev: r - 1 });
      expect(TEXT(stale)).toContain(`rev actual ${r}`);
    });
  });

  // ─── export ───────────────────────────────────────────────────────────────

  describe("projection_items_export", () => {
    it("exports json and markdown", async () => {
      await handleProjectionItemsUpsert(ctx, { item: payment() as Item, expected_rev: await rev() });
      const j = await handleProjectionItemsExport(ctx, { format: "json" });
      const doc = JSON.parse(TEXT(j));
      expect(doc.items[0].id).toBe("tax-m100-1");
      const md = await handleProjectionItemsExport(ctx, { format: "markdown" });
      expect(TEXT(md)).toContain("Cuota M100");
      expect(TEXT(md)).toContain("| Fecha | Concepto |");
    });
  });

  // ─── config ───────────────────────────────────────────────────────────────

  describe("projection_config_update", () => {
    it("applies a partial patch keeping the rest and persists it", async () => {
      const res = await handleProjectionConfigUpdate(ctx, {
        patch: {
          historyMonths: 3,
          rangeMode: "max",
          incomeGraceDays: 9,
          debtLinks: [{ liabilityId: "5", billId: "9" }],
          excludedCategories: ["Impuestos"],
        },
      });
      expect(res.isError, TEXT(res)).toBeFalsy();
      const cfg = await readConfig(engine);
      expect(cfg.historyMonths).toBe(3);
      expect(cfg.rangeMode).toBe("max");
      expect(cfg.incomeGraceDays).toBe(9);
      expect(cfg.debtLinks).toEqual([{ liabilityId: "5", billId: "9" }]);
      expect(cfg.excludedCategories).toEqual(["Impuestos"]);
      expect(cfg.horizonMonths).toBe(12);
      expect(cfg.subscriptionOnlyCategories).toEqual(defaultConfig().subscriptionOnlyCategories);
      expect(JSON.parse(TEXT(res).split("\n\n")[1]!)).toEqual(cfg);
    });

    it("stores accounts (each key replaces its value) and restores it", async () => {
      const prev = await readConfig(engine);
      const accounts = {
        incomeAccountId: "1",
        fundAccountId: "2",
        defaultAccountId: "1",
        cards: [
          {
            accountId: "3",
            cutDay: 20,
            payDay: 5,
            fromAccountId: "1",
            rule: "fixed" as const,
            fixedAmount: 100,
            paymentOverrides: [{ month: "2099-01", amount: 50 }],
          },
        ],
      };
      const res = await handleProjectionConfigUpdate(ctx, { patch: { accounts } });
      expect(res.isError, TEXT(res)).toBeFalsy();
      expect((await readConfig(engine)).accounts).toEqual({
        ...accounts,
        nonSpendingAccountIds: [],
        categoryAccounts: {},
        billAccounts: {},
      });
      const res2 = await handleProjectionConfigUpdate(ctx, { patch: { accounts: { fundAccountId: "3", cards: [] } } });
      expect(res2.isError, TEXT(res2)).toBeFalsy();
      const cfg = await readConfig(engine);
      expect(cfg.accounts.fundAccountId).toBe("3");
      expect(cfg.accounts.cards).toEqual([]);
      expect(cfg.accounts.incomeAccountId).toBe("1"); // keys not in the patch are kept
      await writeConfig(engine, prev);
      expect((await readConfig(engine)).accounts).toEqual(prev.accounts);
    });

    it("merges accounts by key, preserving stored keys not in the patch", async () => {
      const prev = await readConfig(engine);
      const accounts = {
        incomeAccountId: "1",
        fundAccountId: "2",
        defaultAccountId: "1",
        cards: [],
        nonSpendingAccountIds: ["4"],
        categoryAccounts: { Comida: "2" },
        billAccounts: { "9": "1" },
      };
      expect(ProjectionConfigPatchSchema.parse({ accounts: { categoryAccounts: { Ocio: "3" } } })).toEqual({
        accounts: { categoryAccounts: { Ocio: "3" } },
      });
      try {
        const r1 = await handleProjectionConfigUpdate(ctx, { patch: { accounts } });
        expect(r1.isError, TEXT(r1)).toBeFalsy();
        const r2 = await handleProjectionConfigUpdate(ctx, { patch: { accounts: { categoryAccounts: { Ocio: "3" } } } });
        expect(r2.isError, TEXT(r2)).toBeFalsy();
        expect((await readConfig(engine)).accounts).toEqual({ ...accounts, categoryAccounts: { Ocio: "3" } });
      } finally {
        await writeConfig(engine, prev);
      }
    });

    it("null in accounts removes the key (incl. surplusAccountId and deprecated keys)", async () => {
      const prev = await readConfig(engine);
      try {
        const r1 = await handleProjectionConfigUpdate(ctx, {
          patch: { accounts: { incomeAccountId: "1", fundAccountId: "2", surplusAccountId: "2", cards: [], operatingAccountIds: ["1"] } as never },
        });
        expect(r1.isError, TEXT(r1)).toBeFalsy();
        const r2 = await handleProjectionConfigUpdate(ctx, { patch: { accounts: { surplusAccountId: null, operatingAccountIds: null } as never } });
        expect(r2.isError, TEXT(r2)).toBeFalsy();
        const acc = (await readConfig(engine)).accounts as Record<string, unknown>;
        expect("surplusAccountId" in acc).toBe(false);
        expect("operatingAccountIds" in acc).toBe(false);
        expect(acc.fundAccountId).toBe("2");
      } finally {
        await writeConfig(engine, prev);
      }
    });

    it("still accepts deprecated account keys so old patches do not fail", () => {
      const old = { accounts: { operatingAccountIds: ["1"], incomeBuffer: 100, surplusAccountId: "2" } };
      expect(ProjectionConfigPatchSchema.parse(old)).toEqual(old);
    });

    it("rejects invalid values listing the field, and unknown keys at schema level", async () => {
      const res = await handleProjectionConfigUpdate(ctx, { patch: { historyMonths: 99 } as never });
      expect(res.isError).toBe(true);
      expect(TEXT(res)).toContain("historyMonths");
      expect((await readConfig(engine)).historyMonths).toBe(6);
      expect(ProjectionConfigUpdateSchema.safeParse({ patch: { bogus: 1 } }).success).toBe(false);
    });
  });

  // ─── projection_get ───────────────────────────────────────────────────────

  describe("projection_get", () => {
    async function seedForGet(): Promise<{ payMonth: string; ovMonth: string }> {
      let r = await rev();
      const payDate = addDays(today, 40);
      const ovMonth = addDays(today, 70).slice(0, 7);
      await handleProjectionItemsUpsert(ctx, {
        item: payment({ id: "marker-pay", date: payDate, amount: 777.77, description: "Pago marcador" }) as Item,
        expected_rev: r,
      });
      r += 1;
      await handleProjectionItemsUpsert(ctx, {
        item: {
          id: "marker-ov",
          kind: "categoryOverride",
          status: "fixed",
          category: "Categoria marcador",
          from: ovMonth,
          amount: 555.55,
          currency: "EUR",
        } as Item,
        expected_rev: r,
      });
      return { payMonth: payDate.slice(0, 7), ovMonth };
    }

    it("markdown: header, summary table, sections, and a payment and an override in their month", async () => {
      const { payMonth, ovMonth } = await seedForGet();
      const res = await handleProjectionGet(ctx, { months: 6, detail: "full", format: "markdown" });
      const md = TEXT(res);
      expect(res.isError, md).toBeFalsy();
      expect(md).toContain("# Proyección de flujo de dinero");
      expect(md).not.toContain("ESCENARIO");
      expect(md).toContain(`Hoy: ${today}`);
      expect(md).toContain("Historia usada:");
      expect(md).toContain("Tipos de cambio:");
      expect(md).toContain("Modo de rango:");
      expect(md).toContain("Saldo de partida:");
      for (const label of ["Ingresos", "Gasto variable", "Suscripciones", "Pagos previstos", "Salidas", "Neto", "Saldo al cierre"]) {
        expect(md).toContain(`| ${label} |`);
      }
      expect(md).toContain("## Deudas");
      expect(md).toContain("## Necesidades por cuenta origen");
      expect(md).toContain("## Avisos");
      expect(md).toMatch(/Pago marcador/);
      expect(md).toContain("777.77");
      expect(md).toContain("*555.55"); // manual override marker
      expect(md).toContain("Categoria marcador");

      // The payment must sit in the column of its month.
      const headerLine = md.split("\n").find((l) => l.startsWith("| Concepto |") && l.includes("Plan ") && l.includes(payMonth))!;
      const cols = headerLine.split("|").map((c) => c.trim());
      const idxPay = cols.indexOf(payMonth);
      const idxOv = cols.indexOf(ovMonth);
      const payRow = md.split("\n").find((l) => l.startsWith("| Pago marcador"))!;
      expect(payRow.split("|").map((c) => c.trim())[idxPay]).toBe("777.77");
      const ovRow = md.split("\n").find((l) => l.startsWith("| Categoria marcador"))!;
      expect(ovRow.split("|").map((c) => c.trim())[idxOv]).toBe("*555.55");
    });

    it("shows plan / real / pending for the current month", async () => {
      await seedForGet();
      const summary = TEXT(await handleProjectionGet(ctx, { months: 3, detail: "summary", format: "markdown" }));
      expect(summary).toContain(`## Mes en curso (${today.slice(0, 7)})`);
      expect(summary).toContain("| | Plan | Real | Pendiente |");
      expect(summary).toContain("Mínimo antes del sueldo");
      expect(summary).toContain("| Caja antes del sueldo (sin tarjetas) |");
      expect(summary.indexOf("| Caja antes del sueldo (sin tarjetas) |")).toBeGreaterThan(summary.indexOf("| Mínimo antes del sueldo |"));
      expect(summary).toContain("la deuda de tarjeta no cuenta hasta su pago.");
      expect(summary.indexOf("## Mes en curso")).toBeLessThan(summary.indexOf("## Resumen mensual"));
      const full = TEXT(await handleProjectionGet(ctx, { months: 3, detail: "full", format: "markdown" }));
      const m = today.slice(0, 7);
      expect(full).toContain(`Plan ${m}`);
      expect(full).toContain(`Real ${m}`);
      expect(full).toContain(`Pendiente ${m}`);
      expect(full).toContain("`!` real por encima del plan");
    });

    it("renders card monthly detail sub-rows (engine 0.10.0) without affecting Total", async () => {
      await seedForGet();
      const result = JSON.parse(TEXT(await handleProjectionGet(ctx, { months: 3, format: "json" }))) as ProjectionResult;
      const ab = result.accountBalances;
      const n = ab.rows[0]?.endOfMonth.length ?? 3;
      const z = () => Array<number>(n).fill(0);
      const nums = (v: number) => Array<number>(n).fill(v);
      const base = ab.rows.find((r) => r.kind !== "card") ?? ab.rows[0]!;
      const cardRow = {
        ...base,
        id: "card-synth",
        name: "Visa sintetica",
        kind: "card" as const,
        start: 0,
        startPrimary: 0,
        endOfMonth: z(),
        endOfMonthPrimary: z(),
        card: {
          payment: nums(111),
          paymentPrimary: nums(111),
          installments: nums(22),
          installmentsPrimary: nums(22),
          installmentsRemaining: nums(333),
          installmentsRemainingPrimary: nums(333),
          hasInstallments: true,
        },
      };
      const withCard = (card: typeof cardRow.card): ProjectionResult => ({
        ...result,
        accountBalances: { ...ab, rows: [...ab.rows, { ...cardRow, card }] },
      });
      const before = formatProjectionMarkdown(result, "summary");
      const md = formatProjectionMarkdown(withCard(cardRow.card), "summary");
      expect(md).toContain("Visa sintetica (tarjeta)");
      expect(md).toContain("↳ Pago del mes");
      expect(md).toContain("↳ de lo cual cuotas");
      expect(md).toContain("↳ Cuotas pendientes");
      expect(md).toMatch(/\| ↳ Pago del mes \| {2}\|/);
      // Total row identical with and without the card sub-rows (card balances are zero here).
      const totalLine = (m: string) =>
        m.slice(m.indexOf("## Saldo por cuenta")).split("\n").find((l) => l.startsWith("| **Total**"));
      expect(totalLine(md)).toBeDefined();
      expect(totalLine(md)).toBe(totalLine(before));
      const noInst = formatProjectionMarkdown(withCard({ ...cardRow.card, hasInstallments: false }), "summary");
      expect(noInst).toContain("↳ Pago del mes");
      expect(noInst).not.toContain("↳ de lo cual cuotas");
      expect(noInst).not.toContain("↳ Cuotas pendientes");
    });

    it("renders other-outflows/other-income breakdown (engine 0.15.0) only in full", async () => {
      await seedForGet();
      const result = JSON.parse(TEXT(await handleProjectionGet(ctx, { months: 3, format: "json" }))) as ProjectionResult;
      const n = result.months.length;
      const mkRow = (id: string, label: string, breakdown: NonNullable<Row["breakdown"]>) => ({
        id,
        label,
        values: Array<number>(n).fill(0),
        cells: Array<null>(n).fill(null),
        plan: 0,
        actual: breakdown.reduce((a, c) => a + c.actual, 0),
        breakdown,
      });
      const tx = (journalId: string, description: string, amount: number, currency: string, amountPrimary: number) => ({
        journalId,
        groupId: "g" + journalId,
        date: "2026-11-10",
        description,
        accountId: "1",
        accountName: "Cuenta | X",
        amount,
        currency,
        amountPrimary,
      });
      const synthetic: ProjectionResult = {
        ...result,
        payments: {
          ...result.payments,
          rows: [
            ...result.payments.rows.filter((r) => r.id !== "other-outflows"),
            mkRow("other-outflows", "Other outflows", [
              { category: "Comida", actual: 50, transactions: [tx("901", "Compra sintetica", 50, "EUR", 50), tx("902", "Cena", 10, "USD", 9)] },
            ]),
          ],
        },
        income: {
          ...result.income,
          rows: [...result.income.rows.filter((r) => r.id !== "other-income"), mkRow("other-income", "Other income", [{ category: "Venta", actual: 20, transactions: [tx("903", "Venta bici", 20, "EUR", 20)] }])],
        },
      };
      const full = formatProjectionMarkdown(synthetic, "full");
      expect(full).toContain("#### Other outflows (mes en curso) por categoría");
      expect(full).toContain("#### Other income (mes en curso) por categoría");
      expect(full).toContain("**Comida** 50.00");
      expect(full).toContain("**Venta** 20.00");
      expect(full).toContain("| Fecha | Descripción | Cuenta | Importe | Journal |");
      expect(full).toMatch(/\| 2026-11-10 \| Compra sintetica \| Cuenta \\\| X \| 50\.00 EUR \| 901 \|/);
      expect(full).toMatch(/\| 10\.00 USD \(9\.00\) \| 902 \|/);
      const summary = formatProjectionMarkdown(synthetic, "summary");
      expect(summary).not.toContain("por categoría");
      expect(summary).not.toContain("Compra sintetica");
    });

    describe("budget groups (engine 0.19.0)", () => {
      /** Synthetic result: the variable section holds one budget group with two member categories and one plain row. */
      async function withGroup(rollover: number | null): Promise<ProjectionResult> {
        await seedForGet();
        const result = JSON.parse(TEXT(await handleProjectionGet(ctx, { months: 3, format: "json" }))) as ProjectionResult;
        const n = result.months.length;
        const zeros = () => Array<number>(n).fill(0);
        const child = (label: string, actual: number): Row => ({
          id: `budget:7:${label}`,
          label,
          values: zeros(),
          cells: Array<null>(n).fill(null),
          plan: 0,
          actual,
        });
        const group: Row = {
          id: "budget:7",
          label: "Ropa",
          kind: "budgetGroup",
          budget: { id: "7", name: "Ropa", autoType: "reset", rollover },
          values: [30, 200, 200, 200].slice(0, n),
          cells: Array<null>(n).fill(null),
          plan: 218.05,
          actual: 188.05,
          children: [child("Camisetas", 120.5), child("Zapatos", 67.55)],
        };
        return { ...result, variable: { ...result.variable, rows: [group], planTotal: 218.05, actualTotal: 188.05 } };
      }

      it("shows the group with plan/real/pending and its members indented below, without plan", async () => {
        const md = formatProjectionMarkdown(await withGroup(null), "full");
        const table = md.slice(md.indexOf("### Gasto variable por categoría"));
        const lines = table.split("\n");
        const g = lines.findIndex((l) => l.startsWith("| Ropa (presupuesto)"));
        expect(g).toBeGreaterThan(0);
        expect(lines[g]).toMatch(/^\| Ropa \(presupuesto\) \| 218\.05 \| 188\.05 \| 30\.00 \|/);
        expect(lines[g + 1]).toMatch(/^\| ↳ Camisetas \| {2}\| 120\.50 \|/);
        expect(lines[g + 2]).toMatch(/^\| ↳ Zapatos \| {2}\| 67\.55 \|/);
        expect(lines[g]).not.toContain("rollover");
      });

      it("notes the rollover in the group row only when it is not 0", async () => {
        expect(formatProjectionMarkdown(await withGroup(18.05), "full")).toContain("| Ropa (presupuesto; incluye 18.05 de rollover) |");
        expect(formatProjectionMarkdown(await withGroup(0), "full")).not.toContain("rollover");
      });

      it("keeps kind, budget and children as they come in format json", async () => {
        const result = await withGroup(18.05);
        const row = (JSON.parse(JSON.stringify(result)) as ProjectionResult).variable.rows[0]!;
        expect(row.kind).toBe("budgetGroup");
        expect(row.budget).toEqual({ id: "7", name: "Ropa", autoType: "reset", rollover: 18.05 });
        expect(row.children?.map((c) => c.label)).toEqual(["Camisetas", "Zapatos"]);
      });

      it("renders a group without members and an override group without budgets loaded (budget-name id, empty budget.id)", async () => {
        const base = await withGroup(null);
        const n = base.months.length;
        const bare = (id: string, label: string, budgetId: string, plan: number, actual: number | undefined, children?: Row[]): Row => ({
          id,
          label,
          kind: "budgetGroup",
          budget: { id: budgetId, name: label, autoType: null, rollover: null },
          values: Array<number>(n).fill(plan),
          cells: Array<null>(n).fill(null),
          plan,
          ...(actual === undefined ? {} : { actual }),
          ...(children ? { children } : {}),
        });
        const result: ProjectionResult = {
          ...base,
          variable: {
            ...base.variable,
            rows: [bare("budget:9", "Viajes", "9", 0, 85), bare("budget:10", "Ocio", "10", 40, 5, []), bare("budget-name:Cenas", "Cenas", "", 60, undefined)],
          },
        };
        const md = formatProjectionMarkdown(result, "full");
        const table = md.slice(md.indexOf("### Gasto variable por categoría"));
        expect(table).toMatch(/\| Viajes \(presupuesto\) \| 0\.00 \| 85\.00! \|/);
        expect(table).toMatch(/\| Ocio \(presupuesto\) \| 40\.00 \| 5\.00 \|/);
        expect(table).toMatch(/\| Cenas \(presupuesto\) \| 60\.00 \| {2}\|/);
        expect(table).not.toContain("↳");
        expect(table).not.toContain("undefined");
      });

      it("a section without groups renders as before (no member rows, no marks)", async () => {
        // Sin depender de los datos del Firefly local (que puede tener presupuestos): se quitan los grupos del resultado.
        await seedForGet();
        const result = JSON.parse(TEXT(await handleProjectionGet(ctx, { months: 3, format: "json" }))) as ProjectionResult;
        result.variable.rows = result.variable.rows.filter((r) => (r as Row & { kind?: string }).kind !== "budgetGroup");
        const md = formatProjectionMarkdown(result, "full");
        const table = md.slice(md.indexOf("### Gasto variable por categoría"), md.indexOf("### Suscripciones"));
        expect(table).not.toContain("(presupuesto");
        expect(table).not.toContain("↳");
      });

      it("renders the new warnings in Spanish", async () => {
        const base = await withGroup(null);
        const warnings = [
          { code: "budgetWithoutLimit", month: "2026-12", budget: "Ropa", message: "en" },
          { code: "budgetPeriodUnsupported", budget: "Ropa", message: "en" },
          { code: "memberWithoutBudget", month: "2026-12", category: "Zapatos", budget: "Ropa", count: 2, message: "en" },
          { code: "memberOtherBudget", month: "2026-12", category: "Zapatos", budget: "Ropa", count: 1, message: "en" },
          { code: "memberOverrideIgnored", itemId: "ov-1", category: "Zapatos", budget: "Ropa", message: "en" },
          { code: "budgetsUnavailable", message: "en" },
          { code: "unknownBudget", itemId: "ov-2", budget: "Nada", message: "en" },
          { code: "memberAmbiguous", category: "Ropa", budget: "Compras", count: 1, total: 7, message: "en" },
          { code: "memberByVotesOnly", category: "Zapatos", budget: "Ropa", message: "en" },
          { code: "inactiveBudget", month: "2026-12", category: "Ocio", budget: "Viejo", count: 3, message: "en" },
        ] as ProjectionResult["warnings"];
        const md = formatProjectionMarkdown({ ...base, warnings }, "summary");
        expect(md).not.toMatch(/: en$/m);
        expect(md).toContain("[budgetWithoutLimit] 2026-12: el presupuesto Ropa no tiene límite ni auto-presupuesto mensual en 2026-12: su plan es 0");
        expect(md).toContain("el presupuesto Ropa tiene un auto-presupuesto que no es mensual");
        expect(md).toContain("2 movimiento(s) de Zapatos este mes no tienen presupuesto: se cuentan en Ropa");
        expect(md).toContain("1 movimiento(s) de Zapatos este mes llevan el presupuesto Ropa: se cuentan allí");
        expect(md).toContain("[memberOverrideIgnored] (ov-1): el ajuste ov-1 sobre la categoría Zapatos se ignora porque pertenece al presupuesto Ropa");
        expect(md).toContain("no se pudieron cargar los presupuestos");
        expect(md).toContain("[unknownBudget] (ov-2): el ajuste ov-2 nombra el presupuesto Nada, que no es un presupuesto activo de Firefly");
        expect(md).toContain("Ropa: 1 de 7 movimientos con Compras; no se agrupa");
        expect(md).toContain("Zapatos entró en el grupo Ropa solo por sus movimientos");
        expect(md).toContain("3 movimiento(s) de Ocio este mes llevan el presupuesto Viejo, que no es un presupuesto activo");
        expect(warningText({ code: "negativeBalance", message: "keep me" } as ProjectionResult["warnings"][number])).toBe("keep me");
      });
    });

    it("renders the balance-by-account section in summary and full", async () => {
      await seedForGet();
      for (const detail of ["summary", "full"] as const) {
        const md = TEXT(await handleProjectionGet(ctx, { months: 3, detail, format: "markdown" }));
        expect(md).toContain("## Saldo por cuenta (fin de mes)");
        expect(md).toContain("### Saldo por cuenta antes del sueldo");
        expect(md).toContain("| Cuenta | Hoy |");
        expect(md).toContain("**Total**");
        expect(md).toContain("### Asignación de cuentas");
        expect(md).toMatch(/Control: suma por cuenta = saldo de cierre|⚠ Descuadre por cuenta/);
        expect(md).toContain("### Transferencias proyectadas");
        expect(md.indexOf("## Resumen mensual")).toBeLessThan(md.indexOf("## Saldo por cuenta"));
        expect(md.indexOf("## Saldo por cuenta")).toBeLessThan(md.indexOf("## Deudas"));
      }
    });

    it("summary detail has no per-row tables", async () => {
      await seedForGet();
      const md = TEXT(await handleProjectionGet(ctx, { months: 3, detail: "summary", format: "markdown" }));
      expect(md).not.toContain("## Detalle");
      expect(md).not.toContain("Pago marcador");
    });

    it("splits the table in blocks of 12 months", async () => {
      const md = TEXT(await handleProjectionGet(ctx, { months: 24, detail: "summary", format: "markdown" }));
      const headers = md.split("\n").filter((l) => l.startsWith("| Concepto |"));
      expect(headers).toHaveLength(3); // 25 columns -> 12 + 12 + 1
      expect(headers[0]!.split("|").length - 3).toBe(12);
    });

    it("json: returns the ProjectionResult with the items visible", async () => {
      const { payMonth, ovMonth } = await seedForGet();
      const res = await handleProjectionGet(ctx, { months: 6, detail: "summary", format: "json" });
      const result = JSON.parse(TEXT(res));
      expect(result.months).toHaveLength(7);
      expect(result.meta.today).toBe(today);
      expect(result.meta.scenario).toBe(false);
      expect(result.payments.total[result.months.indexOf(payMonth)]).toBeCloseTo(777.77, 2);
      const ov = result.variable.rows.find((r: { label: string }) => r.label === "Categoria marcador");
      expect(ov.values[result.months.indexOf(ovMonth)]).toBeCloseTo(555.55, 2);
      expect(ov.cells[result.months.indexOf(ovMonth)].manual).toBe(true);
    });

    it("scenario_items change the result but persist nothing", async () => {
      await seedForGet();
      const before = await rev();
      const docBefore = JSON.stringify(await readItems(engine));
      const scenarioDate = addDays(today, 40);
      const res = await handleProjectionGet(ctx, {
        months: 6,
        format: "markdown",
        scenario_items: [
          {
            id: "what-if",
            kind: "payment",
            status: "estimated",
            date: scenarioDate,
            amount: 1234.56,
            currency: "EUR",
            description: "Compra hipotética",
          },
        ],
        detail: "full",
      });
      const md = TEXT(res);
      expect(md).toContain("ESCENARIO, no guardado");
      expect(md).toContain("1234.56");
      expect(await rev()).toBe(before);
      expect(JSON.stringify(await readItems(engine))).toBe(docBefore);
      const plain = TEXT(await handleProjectionGet(ctx, { months: 6, detail: "full", format: "markdown" }));
      expect(plain).not.toContain("1234.56");
    });

    it("scenario_items in a foreign currency get their exchange rate (extraItems)", async () => {
      const month = addDays(today, 40).slice(0, 7);
      const res = await handleProjectionGet(ctx, {
        months: 3,
        format: "json",
        detail: "summary",
        scenario_items: [
          {
            id: "usd-what-if",
            kind: "payment",
            status: "fixed",
            date: addDays(today, 40),
            amount: 100,
            currency: "USD",
            description: "USD hipotético",
          },
        ],
      });
      const result = JSON.parse(TEXT(res));
      expect(result.warnings.some((w: { code: string; currency?: string }) => w.code === "missingRate" && w.currency === "USD")).toBe(false);
      expect(result.payments.total[result.months.indexOf(month)]).toBeGreaterThan(0);
      expect(result.meta.ratesUsed.USD).toBeDefined();
    });

    it("range_mode changes ranged payments", async () => {
      const r = await rev();
      await handleProjectionItemsUpsert(ctx, {
        item: payment({ id: "ranged", amount: 100, range: { min: 80, max: 200 }, status: "estimated" }) as Item,
        expected_rev: r,
      });
      const month = addDays(today, 10).slice(0, 7);
      const get = async (range_mode: "min" | "mid" | "max") => {
        const res = await handleProjectionGet(ctx, { months: 3, format: "json", detail: "summary", range_mode });
        const result = JSON.parse(TEXT(res));
        return result.payments.total[result.months.indexOf(month)] as number;
      };
      expect(await get("min")).toBeCloseTo(80, 2);
      expect(await get("max")).toBeCloseTo(200, 2);
    });

    it("scenario_items with repeated ids is rejected", async () => {
      const dup = { id: "dup", kind: "payment" as const, status: "fixed" as const, date: addDays(today, 40), amount: 10, currency: "EUR", description: "x" };
      const res = await handleProjectionGet(ctx, { detail: "summary", format: "markdown", scenario_items: [dup, { ...dup, amount: 20 }] });
      expect(res.isError).toBe(true);
      expect(TEXT(res)).toContain("dup");
      expect(TEXT(res)).toContain("repetidos");
    });

    it("scenario_remove_ids removes stored items only in that query, flags scenario and warns about unknown ids", async () => {
      const { payMonth } = await seedForGet();
      const before = await rev();
      const base = JSON.parse(TEXT(await handleProjectionGet(ctx, { months: 6, format: "json", detail: "summary" })));
      const idx = base.months.indexOf(payMonth);
      expect(base.payments.total[idx]).toBeGreaterThanOrEqual(777.77);

      const res = await handleProjectionGet(ctx, {
        months: 6,
        format: "json",
        detail: "summary",
        scenario_remove_ids: ["marker-pay"],
      });
      const out = JSON.parse(TEXT(res));
      expect(out.meta.scenario).toBe(true);
      expect(out.payments.total[idx]).toBeCloseTo(base.payments.total[idx] - 777.77, 2);

      const md = TEXT(
        await handleProjectionGet(ctx, { months: 6, format: "markdown", detail: "summary", scenario_remove_ids: ["marker-pay", "no-such-id"] })
      );
      expect(md).toContain("ESCENARIO, no guardado");
      expect(md).toContain("marker-pay");
      expect(md).toMatch(/Aviso: scenario_remove_ids.*no-such-id/);

      // Nothing persisted.
      expect(await rev()).toBe(before);
      expect((await readItems(engine)).items.some((i) => i.id === "marker-pay")).toBe(true);
    });

    it("fetchWithTimeout adds a timeout signal that aborts, and respects an existing signal", async () => {
      let seen: AbortSignal | undefined;
      const base = ((_u: string, init?: { signal?: AbortSignal }) => {
        seen = init?.signal;
        return new Promise((_res, rej) => seen!.addEventListener("abort", () => rej(new Error("aborted"))));
      }) as unknown as typeof fetch;
      await expect(fetchWithTimeout(20, base)("http://x")).rejects.toThrow("aborted");
      expect(seen).toBeInstanceOf(AbortSignal);
      const own = new AbortController();
      void fetchWithTimeout(20, base)("http://x", { signal: own.signal } as never).catch(() => undefined);
      expect(seen).toBe(own.signal);
      own.abort();
    });

    it("returns isError when Firefly is unreachable", async () => {
      const res = await handleProjectionGet(
        { baseUrl: "http://localhost:19999", token: "x" },
        { detail: "summary", format: "markdown" }
      );
      expect(res.isError).toBe(true);
    });
  });

  // ─── scenarios ────────────────────────────────────────────────────────────

  describe("scenarios", () => {
    const created: string[] = [];

    afterAll(async () => {
      // Delete the scenarios created here (dependents first).
      for (const id of [...created].reverse()) await handleProjectionScenarioDelete(ctx, { id });
    });

    const idOf = (res: { content: { type: string; text?: string }[] }): string => {
      const m = TEXT(res).match(/Escenario creado: ([a-z0-9-]+) /);
      expect(m, TEXT(res)).toBeTruthy();
      created.push(m![1]!);
      return m![1]!;
    };

    it("create from base, upsert in the scenario, list/diff/export show it, base stays untouched", async () => {
      const baseRev = await rev();
      let r = baseRev;
      await handleProjectionItemsUpsert(ctx, { item: payment({ id: "base-pay" }) as Item, expected_rev: r });
      r += 1;
      const id = idOf(await handleProjectionScenarioCreate(ctx, { name: "Escenario test A", from: "base" }));

      const list0 = TEXT(await handleProjectionItemsList(ctx, { scenario: id }));
      expect(list0).toContain("Escenario test A");
      expect(list0).toContain("parte de Base");
      expect(list0).toContain("base-pay");
      const rev0 = Number(list0.match(/rev: (\d+)/)![1]);

      const up = await handleProjectionItemsUpsert(ctx, {
        scenario: id,
        item: payment({ id: "scn-pay", amount: 321 }) as Item,
        expected_rev: rev0,
      });
      expect(up.isError, TEXT(up)).toBeFalsy();
      expect(TEXT(up)).toContain("Escenario test A");
      const mod = await handleProjectionItemsUpsert(ctx, {
        scenario: id,
        item: payment({ id: "base-pay", amount: 150 }) as Item,
        expected_rev: rev0 + 1,
      });
      expect(mod.isError, TEXT(mod)).toBeFalsy();

      const list1 = TEXT(await handleProjectionItemsList(ctx, { scenario: id }));
      expect(list1).toContain("scn-pay");
      expect(list1).toContain(`rev: ${rev0 + 2}`);
      // Base has neither the new item nor the change, and its rev did not move.
      const baseDoc = await readItems(engine);
      expect(baseDoc.rev).toBe(r);
      expect(baseDoc.items.map((i) => i.id)).toEqual(["base-pay"]);
      expect(TEXT(await handleProjectionItemsList(ctx, {}))).not.toContain("scn-pay");

      // Stale rev is refused.
      const stale = await handleProjectionItemsUpsert(ctx, { scenario: id, item: payment({ id: "x" }) as Item, expected_rev: rev0 });
      expect(stale.isError).toBe(true);
      expect(TEXT(stale)).toContain("cambió");

      const diff = TEXT(await handleProjectionScenarioDiff(ctx, { id }));
      expect(diff).toContain("### Añadidos");
      expect(diff).toContain("scn-pay");
      expect(diff).toContain("### Modificados");
      expect(diff).toContain("base-pay");
      expect(diff).toContain("### Quitados");
      expect(diff).toContain("parte de Base");

      const ex = TEXT(await handleProjectionItemsExport(ctx, { scenario: id, format: "markdown" }));
      expect(ex).toContain("Escenario test A");
      expect(ex).toContain("321.00");
      expect(TEXT(await handleProjectionItemsExport(ctx, { scenario: id, format: "json" }))).toContain("scn-pay");

      const sl = TEXT(await handleProjectionScenariosList(ctx));
      expect(sl).toMatch(new RegExp(`\\| ${id} \\| Escenario test A \\| Base \\| 2 \\|`));
    });

    it("delete in a scenario leaves the item out only there; replace_series works", async () => {
      const r = await rev();
      await handleProjectionItemsUpsert(ctx, { item: payment({ id: "keep-pay" }) as Item, expected_rev: r });
      const id = idOf(await handleProjectionScenarioCreate(ctx, { name: "Escenario test B" }));
      const rev0 = Number(TEXT(await handleProjectionItemsList(ctx, { scenario: id })).match(/rev: (\d+)/)![1]);
      const del = await handleProjectionItemsDelete(ctx, { scenario: id, id: "keep-pay", expected_rev: rev0 });
      expect(del.isError, TEXT(del)).toBeFalsy();
      expect(TEXT(await handleProjectionItemsList(ctx, { scenario: id }))).not.toContain("keep-pay");
      expect((await readItems(engine)).items.some((i) => i.id === "keep-pay")).toBe(true);
      expect(TEXT(await handleProjectionScenarioDiff(ctx, { id }))).toContain("- keep-pay");
      const none = await handleProjectionItemsDelete(ctx, { scenario: id, id: "nope", expected_rev: rev0 + 1 });
      expect(none.isError).toBe(true);

      const series = (n: number) =>
        payment({ id: `ser-${n}`, series: { id: "ser", n, of: 2 }, date: addDays(today, 20 + n) }) as Item;
      const rs = await handleProjectionItemsReplaceSeries(ctx, {
        scenario: id,
        series_id: "ser",
        items: [series(1), series(2)],
        expected_rev: rev0 + 1,
      });
      expect(rs.isError, TEXT(rs)).toBeFalsy();
      expect(TEXT(await handleProjectionItemsList(ctx, { scenario: id, series_id: "ser" }))).toContain("ser-2");
    });

    it("a payment marked paid in Base is visible in the scenario", async () => {
      const tx = await createTestTransaction(mcpClient, { amount: "100.00", description: "Pago escenario test", source_id: sourceId, source_name: undefined });
      createdTransactions.push(Number(tx.id));
      const journalId = String(
        (tx.attributes as { transactions: { transaction_journal_id: string }[] }).transactions[0]!.transaction_journal_id
      );
      let r = await rev();
      await handleProjectionItemsUpsert(ctx, { item: payment({ id: "to-pay" }) as Item, expected_rev: r });
      r += 1;
      const id = idOf(await handleProjectionScenarioCreate(ctx, { name: "Escenario test C" }));
      const rev0 = Number(TEXT(await handleProjectionItemsList(ctx, { scenario: id })).match(/rev: (\d+)/)![1]);
      await handleProjectionItemsUpsert(ctx, { scenario: id, item: payment({ id: "to-pay", amount: 90 }) as Item, expected_rev: rev0 });

      const mp = await handleProjectionItemsMarkPaid(ctx, { id: "to-pay", journal_ids: [journalId], expected_rev: r });
      expect(mp.isError, TEXT(mp)).toBeFalsy();
      const list = TEXT(await handleProjectionItemsList(ctx, { scenario: id, status: "paid" }));
      expect(list).toContain("to-pay");
      expect(list).toContain("90.00");
    });

    it("create from another scenario, rename, and delete is refused while another depends on it", async () => {
      const a = idOf(await handleProjectionScenarioCreate(ctx, { name: "Escenario test D" }));
      const b = idOf(await handleProjectionScenarioCreate(ctx, { name: "Escenario test E", from: a }));
      expect(TEXT(await handleProjectionScenariosList(ctx))).toMatch(new RegExp(`\\| ${b} \\| Escenario test E \\| Escenario test D \\|`));

      const ren = await handleProjectionScenarioRename(ctx, { id: a, name: "Escenario test D2" });
      expect(ren.isError, TEXT(ren)).toBeFalsy();
      expect(TEXT(await handleProjectionScenariosList(ctx))).toContain("Escenario test D2");

      const refused = await handleProjectionScenarioDelete(ctx, { id: a });
      expect(refused.isError).toBe(true);
      expect(TEXT(refused)).toContain(b);

      const e = created.indexOf(b);
      const ok = await handleProjectionScenarioDelete(ctx, { id: b });
      expect(ok.isError, TEXT(ok)).toBeFalsy();
      created.splice(e, 1);
      const ok2 = await handleProjectionScenarioDelete(ctx, { id: a });
      expect(ok2.isError, TEXT(ok2)).toBeFalsy();
      created.splice(created.indexOf(a), 1);
      expect(TEXT(await handleProjectionScenariosList(ctx))).not.toContain("Escenario test D2");
    });

    it("unknown scenario gives a readable error", async () => {
      const res = await handleProjectionItemsList(ctx, { scenario: "no-such-scenario" });
      expect(res.isError).toBe(true);
      expect(TEXT(res)).toContain("no-such-scenario");
    });

    it("projection_get with scenario and with compare", async () => {
      const id = idOf(await handleProjectionScenarioCreate(ctx, { name: "Escenario test F", from: "empty" }));
      const rev0 = Number(TEXT(await handleProjectionItemsList(ctx, { scenario: id })).match(/rev: (\d+)/)![1]);
      await handleProjectionItemsUpsert(ctx, {
        scenario: id,
        item: payment({ id: "big-pay", date: addDays(today, 40), amount: 4321.1, description: "Pago grande" }) as Item,
        expected_rev: rev0,
      });
      const md = TEXT(await handleProjectionGet(ctx, { months: 6, detail: "summary", format: "markdown", scenario: id }));
      expect(md).toContain("**Escenario guardado:** escenario \"Escenario test F\"");
      expect(md).toContain("## Hitos");
      expect(md).toContain("- Fin de deudas:");
      expect(md).toContain("- Caja antes del sueldo ≥ 0 de forma sostenida desde:");
      expect(md).toContain("- Mínimo total antes del sueldo ≥ 0 sostenido desde:");
      expect(md).toContain("- Ahorro medio tras la última deuda:");
      expect(md.indexOf("## Hitos")).toBeLessThan(md.indexOf("## Mes en curso"));
      expect(md).not.toContain("## Comparación de escenarios");
      const baseJson = JSON.parse(TEXT(await handleProjectionGet(ctx, { months: 6, detail: "summary", format: "json" })));
      const scnJson = JSON.parse(TEXT(await handleProjectionGet(ctx, { months: 6, detail: "summary", format: "json", scenario: id })));
      expect(scnJson.payments.total.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(
        baseJson.payments.total.reduce((a: number, b: number) => a + b, 0) + 4321.1,
        2
      );

      const cmp = TEXT(await handleProjectionGet(ctx, { months: 6, detail: "summary", format: "markdown", compare: [id] }));
      expect(cmp).toContain("## Comparación de escenarios");
      expect(cmp).toContain("Diferencia vs Base al final");
      expect(cmp).toContain("### Mes de pago de las deudas");
      expect(cmp).toContain("### Hitos por escenario");
      expect(cmp).toContain("### Saldo al cierre por mes");
      expect(cmp).toContain("Peor caja antes del sueldo (mes)");
      expect(cmp).toContain("Meses con caja negativa");
      expect(cmp).toContain("### Caja antes del sueldo por mes");
      expect(cmp).toContain("| Escenario test F |");
      expect(cmp).toContain("| Base |");

      const cj = JSON.parse(TEXT(await handleProjectionGet(ctx, { months: 6, detail: "summary", format: "json", compare: [id] })));
      expect(cj.comparison).toHaveLength(2);
      expect(cj.comparison[1].diffVsBaseAtEnd).toBeCloseTo(-4321.1, 2);

      const bad = await handleProjectionGet(ctx, { months: 6, detail: "summary", format: "markdown", compare: ["no-such"] });
      expect(bad.isError).toBe(true);
      const mix = await handleProjectionGet(ctx, { detail: "summary", format: "markdown", compare: [id], scenario_remove_ids: ["x"] });
      expect(mix.isError).toBe(true);
    });
  });
  // ─── notes and reminders (engine 0.18.0) ──────────────────────────────────

  describe("notes and reminders", () => {
    const PREF = "costExplorer.annotations.base";
    const created: string[] = [];
    let prevAnnotations: unknown = null;
    const empty = () => ({ version: 1, rev: 0, updatedAt: new Date(0).toISOString(), note: "", reminders: [] });

    beforeAll(async () => {
      prevAnnotations = await rawPref(PREF);
    });
    beforeEach(async () => {
      await putRaw(PREF, empty());
    });
    afterAll(async () => {
      for (const id of [...created].reverse()) await handleProjectionScenarioDelete(ctx, { id });
      await putRaw(PREF, prevAnnotations ?? empty());
    });

    const revOf = async (scenario?: string): Promise<number> =>
      Number(TEXT(await handleProjectionAnnotationsList(ctx, { scenario })).match(/rev: (\d+)/)![1]);

    it("reminderSlug strips accents and keeps ids unique", () => {
      expect(reminderSlug("Declarar IVA: ¡Último día!", new Set())).toBe("declarar-iva-ultimo-dia");
      expect(reminderSlug("Pagar", new Set(["pagar", "pagar-2"]))).toBe("pagar-3");
      expect(reminderSlug("???", new Set())).toBe("recordatorio");
    });

    it("sets, replaces and clears the note", async () => {
      expect(await revOf()).toBe(0);
      const set = await handleProjectionNoteSet(ctx, { text: "Primera línea\nSegunda", expected_rev: 0 });
      expect(set.isError, TEXT(set)).toBeFalsy();
      expect(TEXT(set)).toContain("Nuevo rev: 1");
      const list = TEXT(await handleProjectionAnnotationsList(ctx, {}));
      expect(list).toContain("rev: 1");
      expect(list).toContain("Primera línea\nSegunda");
      const clear = await handleProjectionNoteSet(ctx, { text: "", expected_rev: 1 });
      expect(TEXT(clear)).toContain("Nota borrada");
      expect(TEXT(await handleProjectionAnnotationsList(ctx, {}))).toContain("(sin nota)");
      expect((await rawPref(PREF)) as { note: string }).toMatchObject({ rev: 2 });
    });

    it("upsert generates a unique slug when id is missing, replaces by id and validates", async () => {
      const a = await handleProjectionReminderUpsert(ctx, { reminder: { text: "Revisar IVA", date: addDays(today, 5) }, expected_rev: 0 });
      expect(a.isError, TEXT(a)).toBeFalsy();
      expect(TEXT(a)).toContain('"id": "revisar-iva"');
      expect(TEXT(a)).toContain('"leadDays": 7');
      const b = await handleProjectionReminderUpsert(ctx, { reminder: { text: "Revisar IVA", date: addDays(today, 6), leadDays: 2 }, expected_rev: 1 });
      expect(TEXT(b)).toContain('"id": "revisar-iva-2"');
      const c = await handleProjectionReminderUpsert(ctx, { reminder: { id: "revisar-iva", text: "Cambiado", date: addDays(today, 9) }, expected_rev: 2 });
      expect(TEXT(c)).toContain("Cambiado");
      const list = TEXT(await handleProjectionAnnotationsList(ctx, {}));
      expect(list).toContain("Recordatorios propios (2)");
      expect(list).not.toContain('"Revisar IVA",\n    "leadDays": 7');
      const bad = await handleProjectionReminderUpsert(ctx, { reminder: { text: "x", date: addDays(today, 1), itemId: "y" }, expected_rev: 3 });
      expect(bad.isError).toBe(true);
      expect(TEXT(bad)).toContain("Exactly one of");
      const none = await handleProjectionReminderUpsert(ctx, { reminder: { text: "x" }, expected_rev: 3 });
      expect(none.isError).toBe(true);
    });

    it("dismisses (whole and per occurrence) and deletes", async () => {
      await handleProjectionReminderUpsert(ctx, { reminder: { id: "r-date", text: "Fecha", date: addDays(today, 3) }, expected_rev: 0 });
      await handleProjectionReminderUpsert(ctx, { reminder: { id: "r-series", text: "Serie", seriesId: "cuotas" }, expected_rev: 1 });
      const whole = await handleProjectionReminderDismiss(ctx, { id: "r-date", expected_rev: 2 });
      expect(whole.isError, TEXT(whole)).toBeFalsy();
      expect(TEXT(whole)).toContain('"dismissed": true');
      const occ = await handleProjectionReminderDismiss(ctx, { id: "r-series", item_id: "cuota-1", expected_rev: 3 });
      expect(TEXT(occ)).toContain('"dismissedItemIds"');
      expect(TEXT(occ)).toContain("cuota-1");
      const badOcc = await handleProjectionReminderDismiss(ctx, { id: "r-date", item_id: "cuota-1", expected_rev: 4 });
      expect(badOcc.isError).toBe(true);
      const missing = await handleProjectionReminderDismiss(ctx, { id: "nope", expected_rev: 4 });
      expect(missing.isError).toBe(true);
      expect(TEXT(missing)).toContain('No existe el recordatorio "nope"');

      const del = await handleProjectionReminderDelete(ctx, { id: "r-date", expected_rev: 4 });
      expect(del.isError, TEXT(del)).toBeFalsy();
      expect(TEXT(del)).toContain("Nuevo rev: 5");
      expect(TEXT(await handleProjectionAnnotationsList(ctx, {}))).not.toContain("r-date");
      expect((await handleProjectionReminderDelete(ctx, { id: "r-date", expected_rev: 5 })).isError).toBe(true);
    });

    it("refuses a stale rev with the standard conflict message", async () => {
      await handleProjectionNoteSet(ctx, { text: "uno", expected_rev: 0 });
      for (const res of [
        await handleProjectionNoteSet(ctx, { text: "dos", expected_rev: 0 }),
        await handleProjectionReminderUpsert(ctx, { reminder: { text: "x", date: addDays(today, 1) }, expected_rev: 0 }),
        await handleProjectionReminderDismiss(ctx, { id: "x", expected_rev: 0 }),
        await handleProjectionReminderDelete(ctx, { id: "x", expected_rev: 0 }),
      ]) {
        expect(res.isError).toBe(true);
        expect(TEXT(res)).toContain("rev actual 1");
        expect(TEXT(res)).toContain("projection_annotations_list");
      }
      expect(((await rawPref(PREF)) as { note: string }).note).toBe("uno");
    });

    it("rejects an unknown scenario", async () => {
      expect((await handleProjectionAnnotationsList(ctx, { scenario: "no-such" })).isError).toBe(true);
      expect((await handleProjectionNoteSet(ctx, { scenario: "no-such", text: "x", expected_rev: 0 })).isError).toBe(true);
    });

    it("projection_get shows notes and reminders (markdown and json), omitting the sections when empty", async () => {
      const r = await rev();
      await handleProjectionItemsUpsert(ctx, { item: payment({ id: "iva-pay", date: addDays(today, 2), amount: 250, description: "Cuota IVA" }) as Item, expected_rev: r });
      await handleProjectionItemsUpsert(ctx, { item: payment({ id: "late-pay", date: addDays(today, -3), description: "Pago tardío" }) as Item, expected_rev: r + 1 });
      const plain = TEXT(await handleProjectionGet(ctx, { detail: "summary", format: "markdown" }));
      expect(plain).not.toContain("## Notas");
      expect(plain).not.toContain("## Recordatorios");

      await handleProjectionNoteSet(ctx, { text: "Esperar reembolso", expected_rev: 0 });
      await handleProjectionReminderUpsert(ctx, { reminder: { id: "r-iva", text: "Pagar IVA", itemId: "iva-pay" }, expected_rev: 1 });
      await handleProjectionReminderUpsert(ctx, { reminder: { id: "r-late", text: "Pagar tarde", itemId: "late-pay" }, expected_rev: 2 });
      await handleProjectionReminderUpsert(ctx, { reminder: { id: "r-gone", text: "Item roto", itemId: "no-existe" }, expected_rev: 3 });

      const md = TEXT(await handleProjectionGet(ctx, { detail: "summary", format: "markdown" }));
      expect(md).toContain("## Notas\n\n**Base**: Esperar reembolso");
      expect(md).toContain("## Recordatorios");
      expect(md).toContain("| Fecha | Días | Texto | Item | Importe | Escenario | Id |");
      expect(md).toMatch(/\| -3 \(vencido\) \| Pagar tarde \| Pago tardío \(late-pay\) \| [\d.]+ \| Base \| r-late \|/);
      expect(md).toMatch(/\| 2 \| Pagar IVA \| Cuota IVA \(iva-pay\) \| 250\.00 \| Base \| r-iva \|/);
      expect(md).toContain("reminderItemMissing");
      expect(md.indexOf("## Notas")).toBeGreaterThan(md.indexOf("Hitos"));
      expect(md.indexOf("## Recordatorios")).toBeLessThan(md.indexOf("## Mes en curso"));

      const js = JSON.parse(TEXT(await handleProjectionGet(ctx, { detail: "summary", format: "json" })));
      expect(js.notes).toEqual([{ scopeId: "base", scopeName: "Base", text: "Esperar reembolso" }]);
      expect(js.reminders.map((x: { reminderId: string }) => x.reminderId)).toEqual(["r-late", "r-iva"]);
    });

    it("a scenario sees its own plus its origins; Base sees only its own", async () => {
      const mk = async (name: string, from?: string) => {
        const res = await handleProjectionScenarioCreate(ctx, { name, from });
        const id = TEXT(res).match(/Escenario creado: ([a-z0-9-]+) /)![1]!;
        created.push(id);
        return id;
      };
      const parent = await mk("Anot padre");
      const child = await mk("Anot hijo", parent);

      await handleProjectionNoteSet(ctx, { text: "nota base", expected_rev: 0 });
      await handleProjectionReminderUpsert(ctx, { reminder: { id: "rb", text: "Recordar base", date: addDays(today, 1) }, expected_rev: 1 });
      await handleProjectionNoteSet(ctx, { scenario: parent, text: "nota padre", expected_rev: await revOf(parent) });
      await handleProjectionNoteSet(ctx, { scenario: child, text: "nota hijo", expected_rev: await revOf(child) });
      await handleProjectionReminderUpsert(ctx, {
        scenario: child,
        reminder: { id: "rc", text: "Recordar hijo", date: addDays(today, 2) },
        expected_rev: await revOf(child),
      });

      const childMd = TEXT(await handleProjectionGet(ctx, { scenario: child, detail: "summary", format: "markdown" }));
      const iBase = childMd.indexOf("**Base**: nota base");
      const iParent = childMd.indexOf("**Anot padre**: nota padre");
      const iChild = childMd.indexOf("**Anot hijo**: nota hijo");
      expect(iBase).toBeGreaterThan(-1);
      expect(iParent).toBeGreaterThan(iBase);
      expect(iChild).toBeGreaterThan(iParent);
      expect(childMd).toMatch(/Recordar base \|.*\| Base \| rb \|/);
      expect(childMd).toMatch(/Recordar hijo \|.*\| Anot hijo \| rc \|/);

      const baseMd = TEXT(await handleProjectionGet(ctx, { detail: "summary", format: "markdown" }));
      expect(baseMd).toContain("nota base");
      expect(baseMd).not.toContain("nota padre");
      expect(baseMd).not.toContain("nota hijo");
      expect(baseMd).not.toContain("Recordar hijo");
      const parentMd = TEXT(await handleProjectionGet(ctx, { scenario: parent, detail: "summary", format: "markdown" }));
      expect(parentMd).toContain("nota padre");
      expect(parentMd).not.toContain("nota hijo");

      const cmp = JSON.parse(TEXT(await handleProjectionGet(ctx, { scenario: child, compare: [parent], detail: "summary", format: "json" })));
      expect(cmp.projection.notes.map((n: { scopeId: string }) => n.scopeId)).toEqual(["base", parent, child]);

      const list = TEXT(await handleProjectionAnnotationsList(ctx, { scenario: child }));
      expect(list).toContain("Recordatorios propios (1)");
      expect(list).toContain("### Base (base)");
      expect(list).toContain("nota padre");
      expect(list).not.toContain("nota hijo\n\nRecordatorios: (ninguno)");
    });
  });
});

import { z, ZodError } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  ItemSchema,
  CashflowConfigSchema,
  AccountsConfigSchema,
  RangeModeSchema,
  FireflyApiError,
  InvalidDocumentError,
  DocumentTooLargeError,
  RevConflictError,
  InvalidOperationError,
  ItemNotFoundError,
  applyItemsOperation,
  computeProjection,
  createFireflyClient,
  exportItems,
  loadProjectionData,
  readConfig,
  readItems,
  writeConfig,
  writeItems,
} from "firefly-cashflow-engine";
import type {
  CashflowConfig,
  FetchLike,
  FireflyClient as EngineClient,
  Item,
  ProjectionResult,
  Row,
  Section,
} from "firefly-cashflow-engine";

// ─── Context ──────────────────────────────────────────────────────────────────

/** Connection data for the cash-flow engine (it has its own minimal Firefly client). */
export interface ProjectionContext {
  baseUrl: string;
  token: string;
  /** Injected fetch (defaults to the global one). */
  fetch?: FetchLike;
  /** Returns today's local date (YYYY-MM-DD, according to TZ). Overridable in tests. */
  today?: () => string;
}

/** Today's date in the process time zone (TZ), as YYYY-MM-DD. */
export function localToday(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Wraps a fetch so every request carries a timeout signal (a signal already present is respected). */
export function fetchWithTimeout(timeoutMs: number, base: typeof fetch = globalThis.fetch): FetchLike {
  return (url, init) => {
    const signal = (init as { signal?: AbortSignal } | undefined)?.signal ?? AbortSignal.timeout(timeoutMs);
    return base(url, { ...init, signal }) as ReturnType<FetchLike>;
  };
}

function engineClient(ctx: ProjectionContext): EngineClient {
  return createFireflyClient({ baseUrl: ctx.baseUrl, token: ctx.token, fetch: ctx.fetch });
}

// ─── Schemas ──────────────────────────────────────────────────────────────────

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ExpectedRev = z
  .number()
  .int()
  .nonnegative()
  .describe("Revision of the items list you read (rev from projection_items_list). The write fails if the list changed since");

export const ProjectionGetSchema = z.object({
  months: z
    .number()
    .int()
    .min(1)
    .max(60)
    .optional()
    .describe("Horizon in months after the current one (1-60). Defaults to the configured horizon"),
  detail: z
    .enum(["summary", "full"])
    .default("summary")
    .describe("summary = monthly totals; full = also tables by category, subscription and payment series"),
  range_mode: RangeModeSchema.optional().describe(
    "How ranges (min/max) are resolved: min, mid or max. Defaults to the configured mode"
  ),
  scenario_items: z
    .array(ItemSchema)
    .optional()
    .describe(
      "What-if items: same id replaces a stored item, others are added (ids must be unique). To remove stored items from the what-if use scenario_remove_ids; status 'paid' does NOT remove overrides or adjustments. Nothing is saved"
    ),
  scenario_remove_ids: z
    .array(z.string().min(1))
    .optional()
    .describe(
      "What-if: ids of stored items to leave out of this query only (e.g. a categoryOverride or billAdjustment). Unknown ids only produce a notice. Nothing is saved"
    ),
  format: z.enum(["markdown", "json"]).default("markdown").describe("Output format"),
});

export const ProjectionItemsListSchema = z.object({
  kind: z.enum(["payment", "income", "categoryOverride", "billAdjustment", "cardInstallments"]).optional(),
  status: z.enum(["estimated", "fixed", "partial", "paid"]).optional(),
  from: z.string().regex(DATE_RE, "Use YYYY-MM-DD").optional().describe("Items on or after this date (overrides: by month)"),
  to: z.string().regex(DATE_RE, "Use YYYY-MM-DD").optional().describe("Items on or before this date (overrides: by month)"),
  series_id: z.string().min(1).optional().describe("Only payments of this series"),
  category: z.string().min(1).optional().describe("Exact category name"),
  tax_period: z.string().min(1).optional().describe("Only payments whose tax.period equals this"),
});

export const ProjectionItemsUpsertSchema = z.object({
  item: ItemSchema.describe(
    "Item to create or replace (matched by id). kind: payment | income | categoryOverride | billAdjustment | cardInstallments. cardInstallments = ONE item per deferred card purchase (cuotas): {cardAccountId, description, firstMonth (YYYY-MM, payment month of the FIRST PENDING installment), count (pending installments), amount (principal per installment, card currency), fee? (one-off fee; if omitted it is computed from the card's accounts.cards[].installmentFees by count and operation), feeAlreadyCharged? (true for purchases already in progress: the fee was charged before), operation? purchase|cash}. It is not counted in the monthly totals of items_list. categoryOverride replaces the automatic average of a category from `from` to `to` (YYYY-MM, inclusive); WITHOUT `to` it applies ONLY to the `from` month (for \"from then on\" use a far month such as 2030-12). billAdjustment, categoryOverride and repeating income accept `schedule`: amounts by month range inside one item ({from, to?, amount, range? only billAdjustment}); uncovered months use `amount`. categoryOverride and billAdjustment accept optional `accountId` (asset account the flow is paid from, for the balance by account). repeating income accepts `repeat.day: \"lastBusinessDay\"` (each occurrence falls on the last business day of its month: Mon-Fri, minus the config `holidays`). billAdjustment amounts may be 0 (no charge); `extendsBill: true` + `until` projects the bill's cadence inside the adjustment window even after the bill's end_date"
  ),
  expected_rev: ExpectedRev,
});

export const ProjectionItemsReplaceSeriesSchema = z.object({
  series_id: z.string().min(1).describe("Series id; all payments with this series.id are replaced"),
  items: z.array(ItemSchema).describe("New payments; every one must carry series.id equal to series_id"),
  expected_rev: ExpectedRev,
});

export const ProjectionItemsMarkPaidSchema = z.object({
  id: z.string().min(1).describe("Item id"),
  journal_ids: z
    .array(z.string().regex(/^\d+$/, "Journal ids are numeric strings"))
    .min(1)
    .describe("Firefly transaction journal ids of these payments (each is checked to exist); added to the ones already linked"),
  paid_amount: z
    .number()
    .positive()
    .optional()
    .describe(
      "Amount paid by THESE journals; it is ADDED to what the item already had paid. If the total reaches the item amount it becomes 'paid' (paying more is not an error); otherwise 'partial'. Omit = paid in full"
    ),
  expected_rev: ExpectedRev,
});

export const ProjectionItemsDeleteSchema = z.object({
  id: z.string().min(1).optional().describe("Item id to delete"),
  series_id: z.string().min(1).optional().describe("Series id: deletes every payment of the series"),
  expected_rev: ExpectedRev,
});

export const ProjectionItemsExportSchema = z.object({
  format: z.enum(["json", "markdown"]).describe("Export format"),
});

// `accounts` in the patch is partial too (no required keys, no injected defaults) and is merged by key.
// In `accounts`, null deletes the key from the stored configuration.
const AccountsPatchSchema = z
  .object(
    Object.fromEntries(
      Object.entries(AccountsConfigSchema.partial().shape).map(([k, v]) => [k, (v as z.ZodTypeAny).nullable().optional()]),
    ) as unknown as { [K in keyof typeof AccountsConfigSchema.shape]: z.ZodOptional<z.ZodTypeAny> },
  )
  .strict();

export const ProjectionConfigPatchSchema = CashflowConfigSchema.omit({ version: true })
  .extend({ accounts: AccountsPatchSchema })
  .partial()
  .strict();

export const ProjectionConfigUpdateSchema = z.object({
  patch: ProjectionConfigPatchSchema.describe(
    "Subset of the configuration: horizonMonths, historyMonths, excludedCategories, subscriptionOnlyCategories, excludedAccountIds, holidays [YYYY-MM-DD non-business days for repeat.day lastBusinessDay], debtLinks [{liabilityId, billId}], fxOverrides {CODE: factor to primary currency}, rangeMode, accounts {incomeAccountId, fundAccountId, cards:[{accountId, cutDay, payDay, fromAccountId, rule statement|fixed, fixedAmount, paymentOverrides:[{month, amount}], installmentFees?:{purchase?:[{count, pct, minFee?}], cash?:[...]} (fee schedule for installment purchases/cash advances, used by cardInstallments items without explicit fee)}], defaultAccountId, nonSpendingAccountIds [asset ids the inference never picks], categoryAccounts {category: accountId}, billAccounts {billId: accountId}}. Money between own accounts follows one automatic policy: on each salary day every account with payments receives what it needs until the next salary (from the income account, then the fund), the income account keeps its own payments, the rest goes to the fund; removed options are ignored. Top-level arrays/objects replace the stored value; accounts is merged by key: send only the keys you change; each key replaces its stored value; null removes the key"
  ),
});

export type ProjectionGetParams = z.input<typeof ProjectionGetSchema>;
export type ProjectionItemsListParams = z.infer<typeof ProjectionItemsListSchema>;
export type ProjectionItemsUpsertParams = z.input<typeof ProjectionItemsUpsertSchema>;
export type ProjectionItemsReplaceSeriesParams = z.input<typeof ProjectionItemsReplaceSeriesSchema>;
export type ProjectionItemsMarkPaidParams = z.input<typeof ProjectionItemsMarkPaidSchema>;
export type ProjectionItemsDeleteParams = z.input<typeof ProjectionItemsDeleteSchema>;
export type ProjectionItemsExportParams = z.infer<typeof ProjectionItemsExportSchema>;
export type ProjectionConfigUpdateParams = z.input<typeof ProjectionConfigUpdateSchema>;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function text(t: string): CallToolResult {
  return { content: [{ type: "text", text: t }] };
}

function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

function zodDetail(error: ZodError): string {
  return error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
}

/** Maps engine and API errors to readable tool errors. */
export function projectionError(action: string, error: unknown): CallToolResult {
  if (error instanceof RevConflictError) {
    return fail(
      `La lista cambió (rev actual ${error.currentRev}). Vuelve a leer con projection_items_list y repite.`
    );
  }
  if (error instanceof ZodError) {
    return fail(`Error ${action}: validación fallida: ${zodDetail(error)}`);
  }
  if (
    error instanceof InvalidDocumentError ||
    error instanceof InvalidOperationError ||
    error instanceof ItemNotFoundError ||
    error instanceof DocumentTooLargeError ||
    error instanceof FireflyApiError
  ) {
    return fail(`Error ${action}: ${error.message}`);
  }
  const message = error instanceof Error ? error.message : String(error);
  return fail(`Error ${action}: ${message}`);
}

const nowIso = () => new Date().toISOString();

function esc(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function json(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function itemMonth(item: Item): string {
  if (item.kind === "cardInstallments") return item.firstMonth;
  return item.kind === "payment" || item.kind === "income" ? item.date.slice(0, 7) : item.from.slice(0, 7);
}

function itemDateLabel(item: Item): string {
  switch (item.kind) {
    case "payment":
      return item.date;
    case "income":
      return item.repeat
        ? `${item.date} (cada ${item.repeat.every}${item.repeat.until ? ` hasta ${item.repeat.until}` : ""})`
        : item.date;
    case "categoryOverride":
      return item.to && item.to !== item.from ? `${item.from}..${item.to}` : item.from;
    case "billAdjustment":
      return item.until ? `${item.from}..${item.until}` : `desde ${item.from}`;
    case "cardInstallments":
      return `desde ${item.firstMonth} ×${item.count}`;
  }
}

function itemLabel(item: Item): string {
  switch (item.kind) {
    case "payment":
    case "income":
      return item.description;
    case "categoryOverride":
      return `${item.category}${item.description ? ` · ${item.description}` : ""}`;
    case "billAdjustment":
      return `suscripción ${item.billId}${item.description ? ` · ${item.description}` : ""}${item.extendsBill ? " (extiende la suscripción)" : ""}`;
    case "cardInstallments":
      return `tarjeta ${item.cardAccountId} · ${item.description}`;
  }
}

function itemCurrency(item: Item): string {
  if (item.kind === "cardInstallments") return "(tarjeta)";
  return item.kind === "billAdjustment" ? (item.currency ?? "(suscripción)") : item.currency;
}

function scheduleLabel(item: Item): string {
  if (item.kind === "payment" || item.kind === "cardInstallments" || !item.schedule?.length) return "";
  const parts = [...item.schedule]
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((e) => {
      const rng = "range" in e && e.range ? ` [${e.range.min}–${e.range.max}]` : "";
      return `${e.to ? `${e.from}..${e.to}` : `desde ${e.from}`} ${e.amount.toFixed(2)}${rng}`;
    });
  return ` · tramos: ${parts.join("; ")}`;
}

function installmentFeeLabel(item: Item): string {
  if (item.kind !== "cardInstallments") return "";
  const fee = item.fee !== undefined ? ` + comisión ${item.fee.toFixed(2)}` : "";
  return `${fee}${item.feeAlreadyCharged ? " (comisión ya cobrada)" : ""}`;
}

function itemSeries(item: Item): string {
  return item.kind === "payment" && item.series ? `${item.series.id} ${item.series.n}/${item.series.of}` : "";
}

// ─── projection_get ───────────────────────────────────────────────────────────

function fmt(n: number, dp: number): string {
  return n.toFixed(dp);
}

function chunk<T>(arr: T[], size: number): { start: number; items: T[] }[] {
  const out: { start: number; items: T[] }[] = [];
  for (let i = 0; i < arr.length; i += size) out.push({ start: i, items: arr.slice(i, i + size) });
  return out;
}

const BLOCK = 12;

function table(
  months: string[],
  rows: { label: string; cell: (i: number) => string; lead?: string[] }[],
  firstHeader = "Concepto",
  lead?: { headers: string[]; firstMonthHeader: string }
): string {
  const blocks = chunk(months, BLOCK).map(({ start, items }, bi) => {
    const useLead = lead !== undefined && bi === 0;
    const heads = useLead ? [...lead.headers, lead.firstMonthHeader, ...items.slice(1)] : items;
    const head = `| ${firstHeader} | ${heads.join(" | ")} |`;
    const sep = `|---|${heads.map(() => "---:").join("|")}|`;
    const body = rows
      .map((r) => {
        const cells = items.map((_, k) => r.cell(start + k));
        const all = useLead ? [...(r.lead ?? lead.headers.map(() => "")), ...cells] : cells;
        return `| ${esc(r.label)} | ${all.join(" | ")} |`;
      })
      .join("\n");
    return `${head}\n${sep}\n${body}`;
  });
  return blocks.join("\n\n");
}

function rowCell(row: Row, i: number, dp: number): string {
  const v = fmt(row.values[i] ?? 0, dp);
  const cell = row.cells[i];
  if (!cell) return v;
  const marks = `${cell.manual ? "*" : ""}${cell.estimated ? "~" : ""}`;
  const range = cell.range ? ` (${fmt(cell.range.min, dp)}–${fmt(cell.range.max, dp)})` : "";
  const stretch = cell.scheduleFrom?.length ? ` [tramo ${cell.scheduleFrom.join(", ")}]` : "";
  return `${marks}${v}${range}${stretch}`;
}

function planActualCells(plan: number | undefined, actual: number | undefined, dp: number, outflow: boolean): string[] {
  const over = outflow && plan !== undefined && actual !== undefined && actual > plan;
  return [plan === undefined ? "" : fmt(plan, dp), actual === undefined ? "" : `${fmt(actual, dp)}${over ? "!" : ""}`];
}

function sectionTable(
  title: string,
  section: Section,
  months: string[],
  dp: number,
  outflow: boolean,
  currentMonth: string
): string {
  if (section.rows.length === 0) return `### ${title}\n\n(sin filas)`;
  const rows: { label: string; cell: (i: number) => string; lead?: string[] }[] = section.rows.map((r) => ({
    label: r.label,
    cell: (i: number) => rowCell(r, i, dp),
    lead: planActualCells(r.plan, r.actual, dp, outflow),
  }));
  rows.push({
    label: "**Total**",
    cell: (i) => `**${fmt(section.total[i] ?? 0, dp)}**`,
    lead: planActualCells(section.planTotal, section.actualTotal, dp, outflow).map((c) => (c ? `**${c}**` : c)),
  });
  return `### ${title}\n\n${table(months, rows, "Concepto", {
    headers: [`Plan ${currentMonth}`, `Real ${currentMonth}`],
    firstMonthHeader: `Pendiente ${currentMonth}`,
  })}`;
}

function accountBalancesSection(result: ProjectionResult, months: string[], dp: number): string {
  const ab = result.accountBalances;
  const primary = result.currency.code;
  const label = (r: (typeof ab.rows)[number]) =>
    r.kind === "card" ? `${r.name} (tarjeta)` : r.kind === "unassigned" ? "Sin asignar" : r.name;
  const money = (v: number, vPrimary: number, cur: string) =>
    cur === primary ? fmt(v, dp) : `${fmt(v, 2)} ${cur} (${fmt(vPrimary, dp)})`;
  const names = new Map(ab.rows.map((r) => [r.id, label(r)]));
  const rows: { label: string; cell: (i: number) => string; lead?: string[] }[] = ab.rows.flatMap((r) => {
    const main = {
      label: label(r),
      cell: (i: number) => money(r.endOfMonth[i] ?? 0, r.endOfMonthPrimary[i] ?? 0, r.currency),
      lead: [money(r.start, r.startPrimary, r.currency)],
    };
    const c = r.kind === "card" ? r.card : undefined;
    if (!c) return [main];
    // Monthly detail sub-rows: informational only, never part of the Total row.
    const sub = (name: string, v: number[], vp: number[]) => ({
      label: `↳ ${name}`,
      cell: (i: number) => money(v[i] ?? 0, vp[i] ?? 0, r.currency),
      lead: [""],
    });
    return [
      main,
      sub("Pago del mes", c.payment, c.paymentPrimary),
      ...(c.hasInstallments
        ? [
            sub("de lo cual cuotas", c.installments, c.installmentsPrimary),
            sub("Cuotas pendientes", c.installmentsRemaining, c.installmentsRemainingPrimary),
          ]
        : []),
    ];
  });
  rows.push({
    label: "**Total**",
    cell: (i) => `**${fmt(ab.rows.reduce((a, r) => a + (r.endOfMonthPrimary[i] ?? 0), 0), dp)}**`,
    lead: [`**${fmt(ab.rows.reduce((a, r) => a + r.startPrimary, 0), dp)}**`],
  });
  const out: string[] = ["## Saldo por cuenta (fin de mes)"];
  out.push(
    ab.rows.length === 0
      ? "(sin cuentas)"
      : table(months, rows, "Cuenta", { headers: ["Hoy"], firstMonthHeader: months[0] ?? "" })
  );
  const bad = ab.check.map((c, i) => ({ c, m: months[i] })).filter((x) => x.c !== 0);
  out.push(
    bad.length === 0
      ? "Control: suma por cuenta = saldo de cierre"
      : `⚠ Descuadre por cuenta: ${bad.map((x) => `${x.m} ${fmt(x.c, dp)}`).join(", ")}`
  );
  // Where the money is at each month's minimum before income (the total equals "Mínimo antes del sueldo").
  const mbi = result.minBeforeIncome;
  if (ab.rows.length > 0 && ab.rows.every((r) => Array.isArray(r.minBeforeIncomePrimary))) {
    out.push("### Saldo por cuenta antes del sueldo");
    const minRows: { label: string; cell: (i: number) => string }[] = [
      { label: "Fecha del mínimo", cell: (i) => mbi.date[i] ?? "inicio de mes" },
      ...ab.rows.map((r) => ({
        label: label(r),
        cell: (i: number) => money(r.minBeforeIncome[i] ?? 0, r.minBeforeIncomePrimary[i] ?? 0, r.currency),
      })),
      { label: "**Total (mínimo antes del sueldo)**", cell: (i) => `**${fmt(mbi.value[i] ?? 0, dp)}**` },
    ];
    out.push(table(months, minRows, "Cuenta"));
    const badMin = (ab.checkMinBeforeIncome ?? []).map((c, i) => ({ c, m: months[i] })).filter((x) => x.c !== 0);
    if (badMin.length > 0) out.push(`⚠ Descuadre por cuenta antes del sueldo: ${badMin.map((x) => `${x.m} ${fmt(x.c, dp)}`).join(", ")}`);
  }
  out.push("### Transferencias proyectadas");
  if (ab.transfers.length === 0) out.push("(ninguna)");
  else {
    const reason = {
      cardPayment: "pago de tarjeta",
      allocation: "reparto",
      fund: "al fondo",
      cover: "cobertura",
      autoTopUp: "recarga automática",
      surplus: "excedente",
    } as const;
    const shown = ab.transfers.slice(0, 30);
    out.push(
      "| Fecha | Desde | Hacia | Importe | Motivo |\n|---|---|---|---:|---|\n" +
        shown
          .map(
            (t) =>
              `| ${t.date} | ${esc(names.get(t.fromId) ?? t.fromId)} | ${esc(names.get(t.toId) ?? t.toId)} | ${fmt(t.amountPrimary, dp)} | ${reason[t.reason]} |`
          )
          .join("\n")
    );
    if (ab.transfers.length > shown.length)
      out.push(`(${ab.transfers.length - shown.length} transferencias más no mostradas; ver format=json)`);
  }
  out.push("### Asignación de cuentas");
  if (ab.assignments.length === 0) out.push("(ninguna)");
  else {
    const kind = { bill: "suscripción", category: "categoría" } as const;
    const rule = { item: "item", config: "config", inferred: "inferida", default: "por defecto", unassigned: "sin asignar", split: "reparto fijo" } as const;
    out.push(
      "| Tipo | Concepto | Cuenta | Regla |\n|---|---|---|---|\n" +
        ab.assignments
          .map((a) => `| ${kind[a.kind]} | ${esc(a.label)} | ${esc(a.accountName)} | ${rule[a.source]} |`)
          .join("\n")
    );
  }
  return out.join("\n\n");
}

export function formatProjectionMarkdown(result: ProjectionResult, detail: "summary" | "full"): string {
  const { meta, months, currency } = result;
  const dp = currency.decimalPlaces;
  const rates = Object.entries(meta.ratesUsed);
  const out: string[] = [];

  out.push(`# Proyección de flujo de dinero${meta.scenario ? " — ESCENARIO, no guardado" : ""}`);
  out.push(
    [
      `- Hoy: ${meta.today} · mes en curso parcial (${months[0]}) + ${meta.horizonMonths} meses`,
      `- Moneda: ${currency.code}`,
      `- Historia usada: ${meta.historyRange.from}–${meta.historyRange.to} (${meta.historyMonthsUsed} de ${meta.historyMonths} meses)`,
      `- Tipos de cambio: ${
        rates.length === 0
          ? "ninguno"
          : rates
              .map(([c, r]) => `${c} ×${r.factor} (${r.source === "override" ? "manual" : (r.date ?? "firefly")})`)
              .join(", ")
      }`,
      `- Modo de rango: ${meta.rangeMode}`,
      ...(meta.scenario ? ["- **ESCENARIO, no guardado**: incluye items hipotéticos que no se han persistido"] : []),
      `- Saldo de partida: ${fmt(result.startingBalance, dp)} ${currency.code}`,
      ...(result.incomeReference !== null
        ? [`- Ingreso mensual de referencia (historia, no sumado): ${fmt(result.incomeReference, dp)}`]
        : []),
    ].join("\n")
  );

  const cm = result.currentMonth;
  const cmRow = (label: string, plan: number, actual: number, pending: number | undefined) =>
    `| ${label} | ${fmt(plan, dp)} | ${fmt(actual, dp)} | ${fmt(pending ?? 0, dp)} |`;
  out.push(
    [
      `## Mes en curso (${cm.month})`,
      "| | Plan | Real | Pendiente |\n|---|---:|---:|---:|\n" +
        [
          cmRow("Ingresos", result.income.planTotal, result.income.actualTotal, result.income.total[0]),
          cmRow("Gasto variable", result.variable.planTotal, result.variable.actualTotal, result.variable.total[0]),
          cmRow("Suscripciones", result.bills.planTotal, result.bills.actualTotal, result.bills.total[0]),
          cmRow("Pagos previstos", result.payments.planTotal, result.payments.actualTotal, result.payments.total[0]),
          cmRow("Salidas", cm.plan.outflow, cm.actual.outflow, result.outflow[0]),
          cmRow("Neto", cm.plan.net, cm.actual.net, result.net[0]),
        ].join("\n"),
      "Pendiente es lo que falta del mes y es lo que usa el saldo; Real son movimientos de Firefly hasta hoy. El real de Pagos previstos e Ingresos sale solo de los journals vinculados con projection_items_mark_paid.",
    ].join("\n\n")
  );

  out.push("## Resumen mensual");
  const line = (label: string, arr: number[]) => ({ label, cell: (i: number) => fmt(arr[i] ?? 0, dp) });
  out.push(
    table(months, [
      line("Ingresos", result.income.total),
      line("Gasto variable", result.variable.total),
      line("Suscripciones", result.bills.total),
      line("Pagos previstos", result.payments.total),
      line("Salidas", result.outflow),
      line("Neto", result.net),
      line("Saldo al cierre", result.balance),
      {
        label: "Mínimo antes del sueldo",
        cell: (i: number) => {
          const d = result.minBeforeIncome.date[i];
          return fmt(result.minBeforeIncome.value[i] ?? 0, dp) + (d ? ` (${d.slice(8, 10)})` : "");
        },
      },
    ])
  );
  out.push(
    "Mínimo antes del sueldo: saldo total más bajo del mes antes del ingreso principal (el saldo al cierre ya incluye el sueldo de fin de mes)."
  );

  out.push(accountBalancesSection(result, months, dp));

  out.push("## Deudas");
  if (result.debts.length === 0) out.push("(sin deudas)");
  else {
    out.push(
      result.debts
        .map(
          (d) =>
            `- ${d.label} (${d.kind === "liability" ? "pasivo" : "cuotas"}): pendiente hoy ${fmt(d.startRemaining, dp)}, ` +
            `${d.payoffMonth ? `termina en ${d.payoffMonth}` : "no termina dentro del horizonte"}` +
            `${d.projectedEndDate ? ` (fin de la suscripción ${d.projectedEndDate})` : ""}`
        )
        .join("\n")
    );
  }

  out.push("## Necesidades por cuenta origen");
  if (result.accountNeeds.length === 0) out.push("(ninguna)");
  else {
    out.push(
      "| Mes | Cuenta | Importe | Desde |\n|---|---|---:|---|\n" +
        result.accountNeeds
          .map((n) => `| ${n.month} | ${esc(n.accountName)} | ${fmt(n.amount, dp)} | ${n.earliestDate} |`)
          .join("\n")
    );
  }

  out.push("## Avisos");
  if (result.warnings.length === 0) out.push("(sin avisos)");
  else {
    out.push(
      result.warnings
        .map(
          (w) =>
            `- [${w.code}]${w.month ? ` ${w.month}` : ""}${w.itemId ? ` (${w.itemId})` : ""}: ${w.message}`
        )
        .join("\n")
    );
  }

  if (detail === "full") {
    out.push("## Detalle\n\nMarcas: `*` importe manual (override), `~` estimado (con rango entre paréntesis), `[tramo AAAA-MM]` tramo del `schedule` aplicado, `!` real por encima del plan. Plan = mes completo, Real = hasta hoy, Pendiente = lo que falta del mes en curso.");
    out.push(sectionTable("Ingresos", result.income, months, dp, false, cm.month));
    out.push(sectionTable("Gasto variable por categoría", result.variable, months, dp, true, cm.month));
    out.push(sectionTable("Suscripciones", result.bills, months, dp, true, cm.month));
    out.push(sectionTable("Pagos previstos (por serie o pago)", result.payments, months, dp, true, cm.month));
  }

  return out.join("\n\n");
}

export async function handleProjectionGet(
  ctx: ProjectionContext,
  params: ProjectionGetParams
): Promise<CallToolResult> {
  try {
    const scenarioItems = params.scenario_items as Item[] | undefined;
    if (scenarioItems) {
      const seen = new Set<string>();
      const dup = new Set<string>();
      for (const i of scenarioItems) (seen.has(i.id) ? dup : seen).add(i.id);
      if (dup.size > 0) {
        return fail(
          `Error computing projection: scenario_items tiene ids repetidos (${[...dup].join(", ")}). Cada id debe aparecer una sola vez.`
        );
      }
    }
    const removeIds = [...new Set(params.scenario_remove_ids ?? [])];
    const today = (ctx.today ?? localToday)();
    const data = await loadProjectionData({
      baseUrl: ctx.baseUrl,
      token: ctx.token,
      fetch: ctx.fetch,
      today,
      ...(params.scenario_items ? { extraItems: params.scenario_items as Item[] } : {}),
    });
    const storedIds = new Set(data.itemsDoc.items.map((i) => i.id));
    const unknownRemove = removeIds.filter((id) => !storedIds.has(id));
    const removeSet = new Set(removeIds);
    const result = computeProjection({
      today: data.today,
      data,
      config: data.config,
      items: removeSet.size > 0 ? data.itemsDoc.items.filter((i) => !removeSet.has(i.id)) : data.itemsDoc.items,
      ...(params.scenario_items ? { scenarioItems: params.scenario_items as Item[] } : {}),
      ...(params.months !== undefined ? { horizonMonths: params.months } : {}),
      ...(params.range_mode ? { rangeMode: params.range_mode } : {}),
    });
    if (removeIds.length > 0) result.meta.scenario = true;
    if (params.format === "json") return text(json(result));
    const md = formatProjectionMarkdown(result, params.detail ?? "summary");
    if (removeIds.length === 0) return text(md);
    const notes = [
      `- Items guardados quitados solo en esta consulta: ${removeIds.filter((id) => storedIds.has(id)).join(", ") || "(ninguno)"}`,
      ...(unknownRemove.length > 0 ? [`- Aviso: scenario_remove_ids sin item guardado con ese id: ${unknownRemove.join(", ")}`] : []),
    ].join("\n");
    const at = md.indexOf("\n\n## Resumen mensual");
    return text(at < 0 ? `${md}\n\n${notes}` : `${md.slice(0, at)}\n${notes}${md.slice(at)}`);
  } catch (error) {
    return projectionError("computing projection", error);
  }
}

// ─── projection_items_list ────────────────────────────────────────────────────

function matchesDateFilter(item: Item, from?: string, to?: string): boolean {
  if (!from && !to) return true;
  if (item.kind === "categoryOverride") {
    // Overrides are compared by month: the override range must overlap [from month, to month].
    const start = item.from;
    const end = item.to ?? item.from;
    if (from && end < from.slice(0, 7)) return false;
    if (to && start > to.slice(0, 7)) return false;
    return true;
  }
  if (item.kind === "income" && item.repeat) {
    // Repeating income covers [date, until ?? infinity]: overlap with [from, to].
    const until = item.repeat.until;
    if (from && until && until < from) return false;
    if (to && item.date > to) return false;
    return true;
  }
  if (item.kind === "cardInstallments") {
    const [y, m] = item.firstMonth.split("-").map(Number);
    const d = new Date(Date.UTC(y!, m! - 1 + item.count - 1, 1));
    const last = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    if (from && last < from.slice(0, 7)) return false;
    if (to && item.firstMonth > to.slice(0, 7)) return false;
    return true;
  }
  const date = item.kind === "billAdjustment" ? item.from : item.date;
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export async function handleProjectionItemsList(
  ctx: ProjectionContext,
  params: ProjectionItemsListParams
): Promise<CallToolResult> {
  try {
    const doc = await readItems(engineClient(ctx));
    const items = doc.items
      .filter((i) => !params.kind || i.kind === params.kind)
      .filter((i) => !params.status || i.status === params.status)
      .filter((i) => matchesDateFilter(i, params.from, params.to))
      .filter((i) => !params.series_id || (i.kind === "payment" && i.series?.id === params.series_id))
      .filter((i) => !params.category || ("category" in i && i.category === params.category))
      .filter((i) => !params.tax_period || (i.kind === "payment" && i.tax?.period === params.tax_period))
      .sort((a, b) => (itemMonth(a) + itemDateLabel(a)).localeCompare(itemMonth(b) + itemDateLabel(b)));

    const out: string[] = [];
    out.push(`rev: ${doc.rev}${doc.updatedAt ? ` (actualizado ${doc.updatedAt})` : ""} · ${items.length} de ${doc.items.length} items`);
    if (items.length > 0) {
      out.push(
        "| id | tipo | fecha/meses | importe | estado | serie | descripción |\n|---|---|---|---:|---|---|---|\n" +
          items
            .map((i) => {
              const amount = i.kind === "payment" && i.status === "partial"
                ? `${i.amount.toFixed(2)} (pagado ${i.paidAmount})`
                : i.amount.toFixed(2);
              const rng = (i.kind === "payment" || i.kind === "billAdjustment") && i.range ? ` [${i.range.min}–${i.range.max}]` : "";
              return `| ${i.id} | ${i.kind} | ${itemDateLabel(i)} | ${amount}${rng}${installmentFeeLabel(i)} ${itemCurrency(i)}${scheduleLabel(i)} | ${i.status} | ${itemSeries(i)} | ${esc(itemLabel(i))} |`;
            })
            .join("\n")
      );
    }

    // Totals per month and currency of the listed cash items (payments and income, nominal amounts).
    const totals = new Map<string, { pay: number; inc: number }>();
    for (const i of items) {
      if (i.kind !== "payment" && i.kind !== "income") continue;
      const key = `${i.date.slice(0, 7)}\u0000${i.currency}`;
      const t = totals.get(key) ?? { pay: 0, inc: 0 };
      if (i.kind === "payment") t.pay += i.amount;
      else t.inc += i.amount;
      totals.set(key, t);
    }
    if (totals.size > 0) {
      out.push(
        "Totales por mes de lo listado (importes nominales de pagos e ingresos; repeticiones de ingresos cuentan una vez):\n\n| Mes | Moneda | Pagos | Ingresos |\n|---|---|---:|---:|\n" +
          [...totals.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, t]) => {
              const [month, cur] = k.split("\u0000");
              return `| ${month} | ${cur} | ${t.pay.toFixed(2)} | ${t.inc.toFixed(2)} |`;
            })
            .join("\n")
      );
    }
    return text(out.join("\n\n"));
  } catch (error) {
    return projectionError("listing projection items", error);
  }
}

// ─── Writes ───────────────────────────────────────────────────────────────────

export async function handleProjectionItemsUpsert(
  ctx: ProjectionContext,
  params: ProjectionItemsUpsertParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const doc = await readItems(client);
    const now = nowIso();
    const { doc: next } = applyItemsOperation(doc, { op: "upsert", item: params.item as Item }, { now });
    const saved = await writeItems(client, next, params.expected_rev, { now });
    const item = saved.items.find((i) => i.id === params.item.id);
    return text(`Item guardado. Nuevo rev: ${saved.rev}\n\n${json(item)}`);
  } catch (error) {
    return projectionError("upserting projection item", error);
  }
}

export async function handleProjectionItemsReplaceSeries(
  ctx: ProjectionContext,
  params: ProjectionItemsReplaceSeriesParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const doc = await readItems(client);
    const now = nowIso();
    const { doc: next, removed } = applyItemsOperation(
      doc,
      { op: "replaceSeries", seriesId: params.series_id, items: params.items as Item[] },
      { now }
    );
    const saved = await writeItems(client, next, params.expected_rev, { now });
    return text(
      `Serie "${params.series_id}" sustituida: quitados ${removed.length}, añadidos ${params.items.length}. Nuevo rev: ${saved.rev}`
    );
  } catch (error) {
    return projectionError("replacing projection series", error);
  }
}

export async function handleProjectionItemsMarkPaid(
  ctx: ProjectionContext,
  params: ProjectionItemsMarkPaidParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    for (const journalId of params.journal_ids) {
      try {
        await client.get(`/transaction-journals/${encodeURIComponent(journalId)}`);
      } catch (error) {
        if (error instanceof FireflyApiError && error.status === 404) {
          return fail(`Error marking item as paid: el journal ${journalId} no existe en Firefly III (404).`);
        }
        throw error;
      }
    }
    const doc = await readItems(client);
    const now = nowIso();
    // paid_amount is what THESE journals paid: it adds to the previous paidAmount.
    // Reaching the item amount means paid in full (engine: no paidAmount => 'paid').
    let paidAmount: number | undefined = params.paid_amount;
    const current = doc.items.find((i) => i.id === params.id);
    if (paidAmount !== undefined && current && current.kind === "payment") {
      const previous = current.status === "partial" ? (current.paidAmount ?? 0) : current.status === "paid" ? current.amount : 0;
      const total = Math.round((previous + paidAmount) * 1e6) / 1e6;
      paidAmount = total >= current.amount ? undefined : total;
    } else if (paidAmount !== undefined && current && current.kind === "income" && paidAmount >= current.amount) {
      paidAmount = undefined;
    }
    const { doc: next } = applyItemsOperation(
      doc,
      {
        op: "markPaid",
        id: params.id,
        journalIds: params.journal_ids,
        ...(paidAmount !== undefined ? { paidAmount } : {}),
      },
      { now }
    );
    const saved = await writeItems(client, next, params.expected_rev, { now });
    const item = saved.items.find((i) => i.id === params.id);
    return text(`Item marcado. Nuevo rev: ${saved.rev}\n\n${json(item)}`);
  } catch (error) {
    return projectionError("marking projection item as paid", error);
  }
}

export async function handleProjectionItemsDelete(
  ctx: ProjectionContext,
  params: ProjectionItemsDeleteParams
): Promise<CallToolResult> {
  try {
    if ((params.id === undefined) === (params.series_id === undefined)) {
      return fail("Error deleting projection items: indica exactamente uno de id o series_id.");
    }
    const client = engineClient(ctx);
    const doc = await readItems(client);
    const { doc: next, removed } = applyItemsOperation(
      doc,
      params.id !== undefined
        ? { op: "delete", id: params.id }
        : { op: "deleteSeries", seriesId: params.series_id! },
      { now: nowIso() }
    );
    if (removed.length === 0) {
      return fail(
        params.id !== undefined
          ? `Error deleting projection items: no existe ningún item con id "${params.id}". No se escribió nada.`
          : `Error deleting projection items: no existe ninguna serie "${params.series_id}". No se escribió nada.`
      );
    }
    const saved = await writeItems(client, next, params.expected_rev);
    return text(
      `Borrados ${removed.length} item(s): ${removed.map((i) => i.id).join(", ") || "(ninguno)"}. Nuevo rev: ${saved.rev}`
    );
  } catch (error) {
    return projectionError("deleting projection items", error);
  }
}

export async function handleProjectionItemsExport(
  ctx: ProjectionContext,
  params: ProjectionItemsExportParams
): Promise<CallToolResult> {
  try {
    const doc = await readItems(engineClient(ctx));
    return text(exportItems(doc, params.format));
  } catch (error) {
    return projectionError("exporting projection items", error);
  }
}

export async function handleProjectionConfigUpdate(
  ctx: ProjectionContext,
  params: ProjectionConfigUpdateParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const current = await readConfig(client);
    const patch = ProjectionConfigPatchSchema.parse(params.patch);
    // accounts is merged by key; a null value (in the patch or left stored by older versions) removes the key.
    const accounts: Record<string, unknown> = { ...current.accounts, ...(patch.accounts ?? {}) };
    for (const k of Object.keys(accounts)) if (accounts[k] === null) delete accounts[k];
    const merged = {
      ...current,
      ...patch,
      accounts,
      version: 1,
    } as CashflowConfig;
    const saved = await writeConfig(client, merged);
    return text(`Configuración guardada.\n\n${json(saved)}`);
  } catch (error) {
    return projectionError("updating projection config", error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

export const projectionGetAnnotations = {
  title: "Get Cash-Flow Projection",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionItemsListAnnotations = {
  title: "List Projection Items",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionItemsUpsertAnnotations = {
  title: "Upsert Projection Item",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionItemsReplaceSeriesAnnotations = {
  title: "Replace Projection Series",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionItemsMarkPaidAnnotations = {
  title: "Mark Projection Item Paid",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionItemsDeleteAnnotations = {
  title: "Delete Projection Items",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: true,
};
export const projectionItemsExportAnnotations = {
  title: "Export Projection Items",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionConfigUpdateAnnotations = {
  title: "Update Projection Config",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

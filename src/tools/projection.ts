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
  nearestPendingTransferOccurrence,
  pendingTransferOccurrences,
  transferOccurrences,
  applyAnnotationsOperation,
  applyItemsOperation,
  applyScenarioItemsOperation,
  compareScenarios,
  computeProjection,
  createScenario,
  deleteScenario,
  createFireflyClient,
  exportItems,
  loadProjectionData,
  readAnnotations,
  readConfig,
  readItems,
  readScenarioIndex,
  renameScenario,
  resolveAnnotationsChain,
  resolveScenarioItems,
  scenarioDiff,
  writeAnnotations,
  writeConfig,
  writeItems,
} from "firefly-cashflow-engine";
import type {
  ActiveReminder,
  AnnotationsOperation,
  CashflowConfig,
  FetchLike,
  FireflyClient as EngineClient,
  Item,
  ItemsOperation,
  ProjectionResult,
  TransferItem,
  Reminder,
  ScenarioEntry,
  ScopeNote,
  ScenarioIndex,
  Row,
  Section,
  Warning,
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

const ScenarioParam = z
  .string()
  .min(1)
  .optional()
  .describe(
    'Saved scenario id (see projection_scenarios_list). Default "base" = the main items list. A scenario stores only its differences from its origin, so changes made in Base (payments marked as paid, new items) show in every scenario. For scenarios, expected_rev is the scenario rev shown by projection_items_list with the same scenario'
  );

export const ProjectionGetSchema = z.object({
  scenario: ScenarioParam.describe(
    'Saved scenario whose items are used instead of Base (default "base"). The output states the scenario name at the top'
  ),
  compare: z
    .array(z.string().min(1))
    .optional()
    .describe(
      "Scenario ids to compare against Base: computes Base + each scenario with the same months and range_mode and appends a comparison (summary, debt payoff months, closing balance per month). Cannot be combined with scenario_items / scenario_remove_ids"
    ),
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
      "What-if items: same id replaces a stored item, others are added (ids must be unique). A what-if replacing a repeating transfer should copy its paidOccurrences, or the months already done are projected again. To remove stored items from the what-if use scenario_remove_ids; status 'paid' does NOT remove overrides or adjustments. Nothing is saved"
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
  scenario: ScenarioParam,
  kind: z.enum(["payment", "income", "transfer", "categoryOverride", "billAdjustment", "cardInstallments"]).optional(),
  status: z.enum(["estimated", "fixed", "partial", "paid"]).optional(),
  from: z.string().regex(DATE_RE, "Use YYYY-MM-DD").optional().describe("Items on or after this date (overrides: by month)"),
  to: z.string().regex(DATE_RE, "Use YYYY-MM-DD").optional().describe("Items on or before this date (overrides: by month)"),
  series_id: z.string().min(1).optional().describe("Only payments of this series"),
  category: z.string().min(1).optional().describe("Exact category name"),
  tax_period: z.string().min(1).optional().describe("Only payments whose tax.period equals this"),
});

export const ProjectionItemsUpsertSchema = z.object({
  scenario: ScenarioParam,
  item: ItemSchema.describe(
    "Item to create or replace (matched by id). kind: payment | income | transfer | categoryOverride | billAdjustment | cardInstallments. transfer = money the user will move between TWO OWN accounts on a date: {date, amount, currency, description, sourceAccountId, destinationAccountId (different, both active asset accounts, not credit cards), status estimated|fixed|paid}. Use it instead of a payment + income pair: it ONLY changes the balance by account, never the total balance, income, outflow or net. To pay a credit card use config accounts.cards[].paymentOverrides, not transfer. cardInstallments = ONE item per deferred card purchase (cuotas): {cardAccountId, description, firstMonth (YYYY-MM, payment month of the FIRST PENDING installment), count (pending installments), amount (principal per installment, card currency), fee? (one-off fee; if omitted it is computed from the card's accounts.cards[].installmentFees by count and operation), feeAlreadyCharged? (true for purchases already in progress: the fee was charged before), operation? purchase|cash}. It is not counted in the monthly totals of items_list. categoryOverride replaces the automatic average of a category from `from` to `to` (YYYY-MM, inclusive); WITHOUT `to` it applies ONLY to the `from` month (for \"from then on\" use a far month such as 2030-12). Instead of `category`, a categoryOverride may carry `budget` (exactly one of the two): the NAME of a Firefly budget, to overwrite that budget's plan (its limit or auto-budget amount; the budget group of variable spending) in Base or in a scenario, with the same from/to/schedule/accountId/accountSplits. Use `budget` when the category belongs to a Firefly budget: an override on a member category is IGNORED (warning memberOverrideIgnored), and a `budget` that is not an active Firefly budget is ignored too (warning unknownBudget). A transfer may also repeat: `repeat` {every: month|quarter|year, until?, day?: \"lastBusinessDay\"} (same as income; `date` is the first occurrence); `schedule` [{from, to?, amount}] (only with repeat) fixes the amount of those months; `auto` {mode: cover|sweep, keep?} makes the engine compute the amount of each occurrence on its day, then `amount` is only a reference (required anyway): cover = what the destination is missing to stay ≥ keep until the next occurrence, sweep = what the source can spare while staying ≥ keep (keep in the item currency, default 0; a schedule entry wins over auto). Use repeat for a recurring move, schedule when the amount changes by period, auto when it should follow the balance; all of them still only move balance between accounts. `paidOccurrences` [{month, journals}] = months already done (normally written by projection_items_mark_paid): when replacing a repeating transfer without paidOccurrences / paidJournals the stored ones are kept; send [] to discard them. billAdjustment, categoryOverride and repeating income also accept `schedule`: amounts by month range inside one item ({from, to?, amount, range? only billAdjustment}); uncovered months use `amount`. categoryOverride and billAdjustment accept optional `accountId` (asset account the flow is paid from, for the balance by account). repeating income accepts `repeat.day: \"lastBusinessDay\"` (each occurrence falls on the last business day of its month: Mon-Fri, minus the config `holidays`). billAdjustment amounts may be 0 (no charge); `extendsBill: true` + `until` projects the bill's cadence inside the adjustment window even after the bill's end_date"
  ),
  expected_rev: ExpectedRev,
});

export const ProjectionItemsReplaceSeriesSchema = z.object({
  scenario: ScenarioParam,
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
      "Amount paid by THESE journals; it is ADDED to what the item already had paid. If the total reaches the item amount it becomes 'paid' (paying more is not an error); otherwise 'partial'. Omit = paid in full. Ignored for transfer items (always paid in full)"
    ),
  occurrence: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM")
    .optional()
    .describe(
      "Repeating transfer items only: month (YYYY-MM) of the occurrence these journals made. Omit to deduce it from the journal dates (the nearest pending occurrence, at most 15 days away)"
    ),
  expected_rev: ExpectedRev,
});

export const ProjectionItemsDeleteSchema = z.object({
  scenario: ScenarioParam,
  id: z.string().min(1).optional().describe("Item id to delete"),
  series_id: z.string().min(1).optional().describe("Series id: deletes every payment of the series"),
  expected_rev: ExpectedRev,
});

export const ProjectionItemsExportSchema = z.object({
  scenario: ScenarioParam,
  format: z.enum(["json", "markdown"]).describe("Export format"),
});

export const ProjectionScenariosListSchema = z.object({});

export const ProjectionScenarioCreateSchema = z.object({
  name: z.string().min(1).describe("Scenario name"),
  from: z
    .string()
    .min(1)
    .default("base")
    .describe(
      '"base" (default): starts from the main items list; "empty": from scratch (no items); or the id of another scenario, which makes a copy that stays linked to it (the new one stores only its own differences from that scenario, which cannot be deleted while this one exists)'
    ),
});

export const ProjectionScenarioRenameSchema = z.object({
  id: z.string().min(1).describe("Scenario id"),
  name: z.string().min(1).describe("New name"),
});

export const ProjectionScenarioDeleteSchema = z.object({
  id: z.string().min(1).describe("Scenario id. Refused while another scenario is based on it"),
});

export const ProjectionScenarioDiffSchema = z.object({
  id: z.string().min(1).describe("Scenario id"),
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
    "Subset of the configuration: horizonMonths, historyMonths, excludedCategories, subscriptionOnlyCategories, excludedAccountIds, holidays [YYYY-MM-DD non-business days for repeat.day lastBusinessDay], debtLinks [{liabilityId, billId}], fxOverrides {CODE: factor to primary currency}, rangeMode, incomeGraceDays [0-31, default 5: days an overdue unreceived occurrence of a repeating income still counts as pending; 0 = none], budgetGroups {\"<Firefly budget name>\": [\"<category>\", …]} (manual fallback of which categories belong to each budget group of variable spending; only used for categories whose budget cannot be deduced from Firefly: majority of their transactions with a budget, then active rules with set_budget and category_is; replaces the stored value), accounts {incomeAccountId, fundAccountId, cards:[{accountId, cutDay, payDay, fromAccountId, rule statement|fixed, fixedAmount, paymentOverrides:[{month, amount}], installmentFees?:{purchase?:[{count, pct, minFee?}], cash?:[...]} (fee schedule for installment purchases/cash advances, used by cardInstallments items without explicit fee)}], defaultAccountId, nonSpendingAccountIds [asset ids the inference never picks], categoryAccounts {category: accountId}, billAccounts {billId: accountId}, fundedVia {accountId: fund or income account id} (real route: that account is always funded from that source; the income account first funds the others, sends its residual to the fund, then the fund funds these)}. Money between own accounts follows one automatic policy: on each salary day every account with payments receives what it needs until the next salary (from the income account, then the fund), the income account keeps its own payments, the rest goes to the fund; removed options are ignored. Top-level arrays/objects replace the stored value; accounts is merged by key: send only the keys you change; each key replaces its stored value; null removes the key"
  ),
});

export type ProjectionGetParams = z.input<typeof ProjectionGetSchema>;
export type ProjectionItemsListParams = z.infer<typeof ProjectionItemsListSchema>;
export type ProjectionItemsUpsertParams = z.input<typeof ProjectionItemsUpsertSchema>;
export type ProjectionItemsReplaceSeriesParams = z.input<typeof ProjectionItemsReplaceSeriesSchema>;
export type ProjectionItemsMarkPaidParams = z.input<typeof ProjectionItemsMarkPaidSchema>;
// ─── Notes and reminders (annotations) ────────────────────────────────────────

const AnnotationsScenarioParam = z
  .string()
  .min(1)
  .optional()
  .describe(
    'Scope: "base" (default) or a saved scenario id (see projection_scenarios_list). Each scope has its own note and reminders; a scenario also sees those of its origins (Base included when it descends from Base)'
  );

const AnnotationsExpectedRev = z
  .number()
  .int()
  .nonnegative()
  .describe(
    "Revision of the notes/reminders document of this scope (rev from projection_annotations_list with the same scenario). The write fails if it changed since. It is NOT the items rev"
  );

export const ProjectionAnnotationsListSchema = z.object({
  scenario: AnnotationsScenarioParam,
});

export const ProjectionNoteSetSchema = z.object({
  scenario: AnnotationsScenarioParam,
  text: z
    .string()
    .max(4000)
    .describe("Free text of the note of this scope (max 4000 characters, line breaks kept). Empty string deletes the note"),
  expected_rev: AnnotationsExpectedRev,
});

const ReminderInput = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-_.]{0,79}$/, "Lower-case slug [a-z0-9][a-z0-9-_.]{0,79}")
    .optional()
    .describe("Reminder id (lower-case slug). Omit to create one: a unique slug is generated from the text. An existing id replaces that reminder"),
  text: z.string().min(1).max(500).describe("What to remember (max 500 characters)"),
  leadDays: z
    .number()
    .int()
    .min(0)
    .max(90)
    .optional()
    .describe("Days of notice: the reminder shows from (due date − leadDays). Default 7"),
  date: z
    .string()
    .optional()
    .describe("YYYY-MM-DD (due that day) or YYYY-MM (due the last day of the month). It closes by itself once the date has passed"),
  itemId: z
    .string()
    .min(1)
    .optional()
    .describe("Id of a payment item: due on that item's date (it follows if the item moves) and closes when the item is paid"),
  seriesId: z
    .string()
    .min(1)
    .optional()
    .describe("Id of a payment series: creates one reminder per pending (unpaid) payment of the series"),
  dismissed: z.boolean().optional().describe("true = closed by hand (prefer projection_reminder_dismiss)"),
  dismissedItemIds: z
    .array(z.string())
    .optional()
    .describe("Series reminders: ids of the payments already dismissed one by one"),
});

export const ProjectionReminderUpsertSchema = z.object({
  scenario: AnnotationsScenarioParam,
  reminder: ReminderInput.describe(
    "Reminder to create or replace. Exactly one of date, itemId or seriesId is required"
  ),
  expected_rev: AnnotationsExpectedRev,
});

export const ProjectionReminderDismissSchema = z.object({
  scenario: AnnotationsScenarioParam,
  id: z.string().min(1).describe("Reminder id"),
  item_id: z
    .string()
    .min(1)
    .optional()
    .describe("Series reminders only: dismiss just the occurrence of this payment id. Omit to dismiss the whole reminder"),
  expected_rev: AnnotationsExpectedRev,
});

export const ProjectionReminderDeleteSchema = z.object({
  scenario: AnnotationsScenarioParam,
  id: z.string().min(1).describe("Reminder id"),
  expected_rev: AnnotationsExpectedRev,
});

export type ProjectionItemsDeleteParams = z.input<typeof ProjectionItemsDeleteSchema>;
export type ProjectionItemsExportParams = z.infer<typeof ProjectionItemsExportSchema>;
export type ProjectionScenarioCreateParams = z.input<typeof ProjectionScenarioCreateSchema>;
export type ProjectionScenarioRenameParams = z.input<typeof ProjectionScenarioRenameSchema>;
export type ProjectionScenarioDeleteParams = z.input<typeof ProjectionScenarioDeleteSchema>;
export type ProjectionScenarioDiffParams = z.input<typeof ProjectionScenarioDiffSchema>;
export type ProjectionConfigUpdateParams = z.input<typeof ProjectionConfigUpdateSchema>;
export type ProjectionAnnotationsListParams = z.input<typeof ProjectionAnnotationsListSchema>;
export type ProjectionNoteSetParams = z.input<typeof ProjectionNoteSetSchema>;
export type ProjectionReminderUpsertParams = z.input<typeof ProjectionReminderUpsertSchema>;
export type ProjectionReminderDismissParams = z.input<typeof ProjectionReminderDismissSchema>;
export type ProjectionReminderDeleteParams = z.input<typeof ProjectionReminderDeleteSchema>;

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
export function projectionError(
  action: string,
  error: unknown,
  listTool = "projection_items_list"
): CallToolResult {
  if (error instanceof RevConflictError) {
    return fail(`La lista cambió (rev actual ${error.currentRev}). Vuelve a leer con ${listTool} y repite.`);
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
  return item.kind === "payment" || item.kind === "income" || item.kind === "transfer"
    ? item.date.slice(0, 7)
    : item.from.slice(0, 7);
}

function itemDateLabel(item: Item): string {
  switch (item.kind) {
    case "payment":
      return item.date;
    case "income":
    case "transfer":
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
    case "transfer":
      return `${item.description} (cuenta ${item.sourceAccountId} → ${item.destinationAccountId})`;
    case "categoryOverride":
      return `${item.budget !== undefined ? `presupuesto ${item.budget}` : item.category}${item.description ? ` · ${item.description}` : ""}`;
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

const MAX_DONE_MONTHS = 6;

/** Done months and next pending occurrence of a repeating transfer (empty for any other item). */
function occurrencesLabel(item: Item, holidays: readonly string[]): string {
  if (item.kind !== "transfer" || !item.repeat) return "";
  const done = (item.paidOccurrences ?? []).map((o) => o.month).sort();
  const hidden = done.length - MAX_DONE_MONTHS;
  const doneText = done.length
    ? ` · hechas: ${hidden > 0 ? `${hidden} anteriores, ` : ""}${done.slice(-MAX_DONE_MONTHS).join(", ")}`
    : "";
  // Far enough past today (or the first date) to always hold the next one of a yearly series.
  const today = localToday();
  const last = `${Number((item.date > today ? item.date : today).slice(0, 4)) + 10}-12-31`;
  const next = pendingTransferOccurrences(item, `${item.date.slice(0, 7)}-01`, last, { holidays })[0];
  return `${doneText}${next ? ` · siguiente pendiente: ${next}` : ""}`;
}

/** Amount cell: an automatic transfer has no real amount (its `amount` is only a reference). */
function amountLabel(item: Item): string {
  if (item.kind === "transfer" && item.auto) {
    const what = item.auto.mode === "cover" ? "lo que falte" : "lo que sobre";
    return `auto: ${what}${item.auto.keep ? ` (dejar ${item.auto.keep.toFixed(2)})` : ""}`;
  }
  return item.kind === "payment" && item.status === "partial"
    ? `${item.amount.toFixed(2)} (pagado ${item.paidAmount})`
    : item.amount.toFixed(2);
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

// ─── Scenario helpers ─────────────────────────────────────────────────────────

const isBase = (scenario: string | undefined): boolean => scenario === undefined || scenario === "base";

function findScenario(index: ScenarioIndex, id: string): ScenarioEntry {
  const entry = index.scenarios.find((s) => s.id === id);
  if (!entry) {
    const known = index.scenarios.map((s) => s.id).join(", ") || "(ninguno)";
    throw new InvalidOperationError(`No existe el escenario "${id}". Escenarios: ${known}. Usa projection_scenarios_list`);
  }
  return entry;
}

/** Origin of a scenario as text: "Base", "vacío" or the name of the other scenario. */
function originLabel(index: ScenarioIndex, entry: ScenarioEntry): string {
  if (entry.basedOn === null) return "vacío";
  if (entry.basedOn === "base") return "Base";
  return index.scenarios.find((s) => s.id === entry.basedOn)?.name ?? entry.basedOn;
}

/** "escenario X (parte de Y)" */
function scenarioNote(index: ScenarioIndex, entry: ScenarioEntry): string {
  return `escenario "${entry.name}" (${entry.id}; parte de ${originLabel(index, entry)})`;
}

/** Items of Base or of a scenario. `rev` is the document rev to pass as expected_rev. */
async function loadScenarioView(
  client: EngineClient,
  scenario: string | undefined
): Promise<{ items: Item[]; rev: number; updatedAt: string; note?: string }> {
  if (isBase(scenario)) {
    const doc = await readItems(client);
    return { items: doc.items, rev: doc.rev, updatedAt: doc.updatedAt };
  }
  const index = await readScenarioIndex(client);
  const entry = findScenario(index, scenario!);
  const r = await resolveScenarioItems(client, entry.id);
  return { items: r.items, rev: r.docRev, updatedAt: r.updatedAt, note: scenarioNote(index, entry) };
}

/** Applies a write operation in a scenario and returns the new doc rev plus the resulting items. */
async function applyInScenario(
  client: EngineClient,
  scenario: string,
  op: ItemsOperation,
  expectedRev: number,
  now: string
): Promise<{ rev: number; removed: Item[]; items: Item[]; note: string }> {
  const index = await readScenarioIndex(client);
  const entry = findScenario(index, scenario);
  const { doc, removed } = await applyScenarioItemsOperation(client, entry.id, op, expectedRev, { now });
  const after = await resolveScenarioItems(client, entry.id);
  return { rev: doc.rev, removed, items: after.items, note: scenarioNote(index, entry) };
}

// ─── projection_get ───────────────────────────────────────────────────────────

function fmt(n: number, dp: number): string {
  return n.toFixed(dp);
}

function breakdownSection(title: string, section: Section, rowId: string, dp: number): string | null {
  const row = section.rows.find((r) => r.id === rowId);
  if (!row?.breakdown || row.breakdown.length === 0) return null;
  const parts: string[] = [`#### ${title}`];
  for (const cat of row.breakdown) {
    parts.push(
      `**${cat.category}** ${fmt(cat.actual, dp)}\n\n` +
        "| Fecha | Descripción | Cuenta | Importe | Journal |\n|---|---|---|---:|---|\n" +
        cat.transactions
          .map((t) => {
            const amt = `${fmt(t.amount, dp)} ${t.currency}`;
            const primary = t.amountPrimary !== t.amount ? ` (${fmt(t.amountPrimary, dp)})` : "";
            return `| ${t.date} | ${esc(t.description)} | ${esc(t.accountName ?? "—")} | ${amt}${primary} | ${t.journalId} |`;
          })
          .join("\n")
    );
  }
  return parts.join("\n\n");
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

/** Label of a section row: a budget group is marked and notes its rollover (already included in its plan). */
function groupLabel(row: Row, dp: number): string {
  if (row.kind !== "budgetGroup") return row.label;
  const rollover = row.budget?.rollover;
  return `${row.label} (presupuesto${rollover ? `; incluye ${fmt(rollover, dp)} de rollover` : ""})`;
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
  const rows: { label: string; cell: (i: number) => string; lead?: string[] }[] = section.rows.flatMap((r) => {
    const main = {
      label: groupLabel(r, dp),
      cell: (i: number) => rowCell(r, i, dp),
      lead: planActualCells(r.plan, r.actual, dp, outflow),
    };
    if (r.kind !== "budgetGroup" || !r.children?.length) return [main];
    // Member categories of a budget group: informational only (real of the current month), never part of the Total row.
    const subs = r.children.map((c) => ({
      label: `↳ ${c.label}`,
      cell: () => "",
      lead: ["", c.actual === undefined ? "" : fmt(c.actual, dp)],
    }));
    return [main, ...subs];
  });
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
      scheduled: "programada",
    } as const;
    const shown = ab.transfers.slice(0, 30);
    out.push(
      "| Fecha | Desde | Hacia | Importe | Motivo |\n|---|---|---|---:|---|\n" +
        shown
          .map(
            (t) =>
              `| ${t.date} | ${esc(names.get(t.fromId) ?? t.fromId)} | ${esc(names.get(t.toId) ?? t.toId)} | ${fmt(t.amountPrimary, dp)} | ${reason[t.reason]}${t.auto ? " (auto)" : ""} |`
          )
          .join("\n")
    );
    const hidden = ab.transfers.slice(shown.length);
    if (hidden.length > 0) {
      const scheduled = hidden.filter((t) => t.reason === "scheduled").length;
      const note = scheduled > 0 ? `, ${scheduled} de ellas programadas` : "";
      out.push(`(${hidden.length} transferencias más no mostradas${note}; ver format=json)`);
    }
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

/** Spanish text of the budget warnings (engine 0.19.0); any other warning keeps the engine's message. */
export function warningText(w: Warning): string {
  const b = w.budget ?? "?";
  const c = w.category ?? "?";
  const item = w.itemId ? ` ${w.itemId}` : "";
  switch (w.code) {
    case "budgetWithoutLimit":
      return `el presupuesto ${b} no tiene límite ni auto-presupuesto mensual${w.month ? ` en ${w.month}` : ""}: su plan es 0`;
    case "budgetPeriodUnsupported":
      return `el presupuesto ${b} tiene un auto-presupuesto que no es mensual: solo se admite el mensual, se trata como si no lo tuviera`;
    case "memberWithoutBudget":
      return `${w.count ?? "?"} movimiento(s) de ${c} este mes no tienen presupuesto: se cuentan en ${b}`;
    case "memberOtherBudget":
      return `${w.count ?? "?"} movimiento(s) de ${c} este mes llevan el presupuesto ${b}: se cuentan allí`;
    case "memberOverrideIgnored":
      return `el ajuste${item} sobre la categoría ${c} se ignora porque pertenece al presupuesto ${b}: sobrescribe el presupuesto con \`budget\``;
    case "memberAmbiguous":
      return `${c}: ${w.count ?? "?"} de ${w.total ?? "?"} movimientos con ${b}; no se agrupa`;
    case "memberByVotesOnly":
      return `${c} entró en el grupo ${b} solo por sus movimientos, sin regla set_budget ni entrada en budgetGroups que lo respalde: ya no se proyecta por separado`;
    case "inactiveBudget":
      return `${w.count ?? "?"} movimiento(s) de ${c} este mes llevan el presupuesto ${b}, que no es un presupuesto activo de Firefly (inactivo o borrado): se cuentan en su grupo o en la categoría`;
    case "budgetsUnavailable":
      return "no se pudieron cargar los presupuestos, sus límites o las reglas de Firefly: el gasto variable se proyecta solo por categoría";
    case "unknownBudget":
      return `el ajuste${item} nombra el presupuesto ${b}, que no es un presupuesto activo de Firefly: se ignora`;
    default:
      return w.message;
  }
}

function milestonesSection(result: ProjectionResult, dp: number): string {
  const m = result.milestones;
  const lastMonth = result.months[result.months.length - 1] ?? "";
  const no = "no dentro del horizonte";
  const debts =
    m.debts.length === 0
      ? "(sin deudas)"
      : m.debts
          .map((d) =>
            d.beyondHorizon
              ? `${d.label} → más allá de ${lastMonth}${d.projectedEndDate ? ` (fin previsto ${d.projectedEndDate})` : ""}`
              : `${d.label} → ${d.payoffMonth}`
          )
          .join(" · ");
  return [
    "## Hitos",
    [
      `- Fin de deudas: ${debts}`,
      `- Caja antes del sueldo ≥ 0 de forma sostenida desde: ${m.cashPositiveFrom ?? no} · peor caja ${fmt(m.worstCash.value, dp)} en ${m.worstCash.month}`,
      `- Mínimo total antes del sueldo ≥ 0 sostenido desde: ${m.totalPositiveFrom ?? no}`,
      m.savings
        ? `- Ahorro medio tras la última deuda: +${fmt(m.savings.monthlyAverage, dp)}/mes (${m.savings.months} meses, desde ${m.savings.fromMonth}; neto con impuestos)`
        : "- Ahorro medio tras la última deuda: no hay meses sin deudas en el horizonte",
    ].join("\n"),
  ].join("\n\n");
}

export function formatProjectionMarkdown(
  result: ProjectionResult,
  detail: "summary" | "full",
  scenarioLine?: string
): string {
  const { meta, months, currency } = result;
  const dp = currency.decimalPlaces;
  const rates = Object.entries(meta.ratesUsed);
  const out: string[] = [];

  out.push(`# Proyección de flujo de dinero${meta.scenario ? " — ESCENARIO, no guardado" : ""}`);
  if (scenarioLine) out.push(`**Escenario guardado:** ${scenarioLine}`);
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

  out.push(milestonesSection(result, dp));
  if (result.notes.length > 0) out.push(notesSection(result.notes));
  if (result.reminders.length > 0) out.push(remindersSection(result.reminders, dp));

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
      {
        label: "Caja antes del sueldo (sin tarjetas)",
        cell: (i: number) => {
          const d = result.cashBeforeIncome.date[i];
          return fmt(result.cashBeforeIncome.value[i] ?? 0, dp) + (d ? ` (${d.slice(8, 10)})` : "");
        },
      },
    ])
  );
  out.push(
    "Mínimo antes del sueldo: saldo total más bajo del mes antes del ingreso principal (el saldo al cierre ya incluye el sueldo de fin de mes).\n\n" +
      "Caja antes del sueldo: lo más bajo que tendrán las cuentas que no son tarjeta antes del ingreso principal; la deuda de tarjeta no cuenta hasta su pago."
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
            `- [${w.code}]${w.month ? ` ${w.month}` : ""}${w.itemId ? ` (${w.itemId})` : ""}: ${warningText(w)}`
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
    const bo = breakdownSection("Other outflows (mes en curso) por categoría", result.payments, "other-outflows", dp);
    if (bo) out.push(bo);
    const bi = breakdownSection("Other income (mes en curso) por categoría", result.income, "other-income", dp);
    if (bi) out.push(bi);
  }

  return out.join("\n\n");
}

/** Notes of the scopes visible to the projection (most general first). */
function notesSection(notes: ScopeNote[]): string {
  return ["## Notas", ...notes.map((n) => `**${n.scopeName}**: ${n.text}`)].join("\n\n");
}

/** Reminders visible today. Days: negative = overdue. */
function remindersSection(reminders: ActiveReminder[], dp: number): string {
  const rows = reminders.map((r) => {
    const days = r.overdue ? `${r.daysLeft} (vencido)` : String(r.daysLeft);
    const item = r.itemId ? `${esc(r.itemDescription ?? r.itemId)} (${r.itemId})` : "—";
    const amount = r.amount === undefined ? "—" : fmt(r.amount, dp);
    return `| ${r.dueDate} | ${days} | ${esc(r.text)} | ${item} | ${amount} | ${esc(r.scopeName)} | ${r.reminderId} |`;
  });
  return (
    "## Recordatorios\n\n| Fecha | Días | Texto | Item | Importe | Escenario | Id |\n|---|---:|---|---|---:|---|---|\n" +
    rows.join("\n")
  );
}

/** Loads and computes the projection of Base or of a saved scenario with the same horizon and range mode. */
async function computeFor(
  ctx: ProjectionContext,
  scenario: string,
  today: string,
  params: ProjectionGetParams
): Promise<{ data: Awaited<ReturnType<typeof loadProjectionData>>; result: ProjectionResult }> {
  const data = await loadProjectionData({
    baseUrl: ctx.baseUrl,
    token: ctx.token,
    fetch: ctx.fetch,
    today,
    ...(scenario === "base" ? {} : { scenario }),
  });
  const annotations = await resolveAnnotationsChain(engineClient(ctx), scenario);
  const result = computeProjection({
    today: data.today,
    data,
    config: data.config,
    items: data.itemsDoc.items,
    annotations,
    ...(params.months !== undefined ? { horizonMonths: params.months } : {}),
    ...(params.range_mode ? { rangeMode: params.range_mode } : {}),
  });
  return { data, result };
}

function comparisonSection(rows: ReturnType<typeof compareScenarios>, months: string[], dp: number): string {
  const last = (xs: number[]) => xs[xs.length - 1] ?? 0;
  const out: string[] = ["## Comparación de escenarios"];
  out.push(
    "| Escenario | Saldo al cierre de " +
      `${months[months.length - 1] ?? ""} | Peor mínimo antes del sueldo (mes) | Meses con mínimo negativo | Peor caja antes del sueldo (mes) | Meses con caja negativa | Fondo al final | Diferencia vs Base al final |\n` +
      "|---|---:|---:|---:|---:|---:|---:|---:|\n" +
      rows
        .map(
          (r) =>
            `| ${esc(r.name)} | ${fmt(last(r.closingBalance), dp)} | ${fmt(r.worstMin.value, dp)} (${r.worstMin.month}) | ${r.negativeMonths} | ${fmt(r.worstCash.value, dp)} (${r.worstCash.month}) | ${r.negativeCashMonths} | ${
              r.fundBalanceAtEnd === null ? "—" : fmt(r.fundBalanceAtEnd, dp)
            } | ${fmt(r.diffVsBaseAtEnd, dp)} |`
        )
        .join("\n")
  );

  out.push("### Mes de pago de las deudas");
  const debts = new Map<string, string>();
  for (const r of rows) for (const [id, d] of Object.entries(r.debtPayoff)) if (!debts.has(id)) debts.set(id, d.label);
  if (debts.size === 0) out.push("(sin deudas)");
  else {
    out.push(
      `| Deuda | ${rows.map((r) => esc(r.name)).join(" | ")} |\n|---|${rows.map(() => "---:").join("|")}|\n` +
        [...debts.entries()]
          .map(([id, label]) => {
            const cells = rows.map((r) => {
              const d = r.debtPayoff[id];
              return d === undefined ? "—" : (d.payoffMonth ?? "no termina");
            });
            return `| ${esc(label)} | ${cells.join(" | ")} |`;
          })
          .join("\n")
    );
  }

  out.push("### Hitos por escenario");
  const msDebts = new Map<string, string>();
  for (const r of rows) for (const d of r.milestones.debts) if (!msDebts.has(d.id)) msDebts.set(d.id, d.label);
  const msNo = "> horizonte";
  out.push(
    `| Escenario | Caja ≥ 0 desde | Mínimo ≥ 0 desde | Peor caja (mes) | Ahorro medio/mes (meses) |${[...msDebts.values()].map((l) => ` ${esc(l)} |`).join("")}\n` +
      `|---|---|---|---:|---:|${[...msDebts.keys()].map(() => "---:|").join("")}\n` +
      rows
        .map((r) => {
          const m = r.milestones;
          const sv = m.savings ? `${fmt(m.savings.monthlyAverage, dp)} (${m.savings.months})` : "—";
          const cells = [...msDebts.keys()].map((id) => {
            const d = m.debts.find((x) => x.id === id);
            return d === undefined ? "—" : d.beyondHorizon ? msNo : (d.payoffMonth ?? msNo);
          });
          return `| ${esc(r.name)} | ${m.cashPositiveFrom ?? msNo} | ${m.totalPositiveFrom ?? msNo} | ${fmt(m.worstCash.value, dp)} (${m.worstCash.month}) | ${sv} |${cells.map((c) => ` ${c} |`).join("")}`;
        })
        .join("\n")
  );

  out.push("### Saldo al cierre por mes");
  out.push(table(months, rows.map((r) => ({ label: r.name, cell: (i: number) => fmt(r.closingBalance[i] ?? 0, dp) })), "Escenario"));

  out.push("### Caja antes del sueldo por mes");
  out.push(table(months, rows.map((r) => ({ label: r.name, cell: (i: number) => fmt(r.cashBeforeIncome[i] ?? 0, dp) })), "Escenario"));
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
    const compareIds = [...new Set((params.compare ?? []).filter((id) => id !== "base"))];
    if (params.compare !== undefined && (params.scenario_items || removeIds.length > 0)) {
      return fail("Error computing projection: compare no se puede combinar con scenario_items ni scenario_remove_ids.");
    }
    const today = (ctx.today ?? localToday)();
    const engine = engineClient(ctx);
    let scenarioLine: string | undefined;
    let scenarioIndex: ScenarioIndex | undefined;
    if (!isBase(params.scenario) || compareIds.length > 0) scenarioIndex = await readScenarioIndex(engine);
    if (!isBase(params.scenario)) {
      scenarioLine = scenarioNote(scenarioIndex!, findScenario(scenarioIndex!, params.scenario!));
    }
    for (const id of compareIds) findScenario(scenarioIndex!, id);
    const data = await loadProjectionData({
      baseUrl: ctx.baseUrl,
      token: ctx.token,
      fetch: ctx.fetch,
      today,
      ...(isBase(params.scenario) ? {} : { scenario: params.scenario }),
      ...(params.scenario_items ? { extraItems: params.scenario_items as Item[] } : {}),
    });
    const storedIds = new Set(data.itemsDoc.items.map((i) => i.id));
    const unknownRemove = removeIds.filter((id) => !storedIds.has(id));
    const removeSet = new Set(removeIds);
    const annotations = await resolveAnnotationsChain(engine, isBase(params.scenario) ? "base" : params.scenario!);
    const result = computeProjection({
      today: data.today,
      data,
      config: data.config,
      annotations,
      items: removeSet.size > 0 ? data.itemsDoc.items.filter((i) => !removeSet.has(i.id)) : data.itemsDoc.items,
      ...(params.scenario_items ? { scenarioItems: params.scenario_items as Item[] } : {}),
      ...(params.months !== undefined ? { horizonMonths: params.months } : {}),
      ...(params.range_mode ? { rangeMode: params.range_mode } : {}),
    });
    if (removeIds.length > 0) result.meta.scenario = true;
    let comparison: ReturnType<typeof compareScenarios> | undefined;
    if (compareIds.length > 0) {
      const base = isBase(params.scenario) ? { data, result } : await computeFor(ctx, "base", today, params);
      const others = [];
      for (const id of compareIds) {
        const r = id === params.scenario ? { data, result } : await computeFor(ctx, id, today, params);
        others.push({ id, name: findScenario(scenarioIndex!, id).name, result: r.result });
      }
      comparison = compareScenarios({ name: "Base", result: base.result }, others, base.data.config);
    }
    if (params.format === "json") return text(json(comparison ? { projection: result, comparison } : result));
    let md = formatProjectionMarkdown(result, params.detail ?? "summary", scenarioLine);
    if (comparison) md = `${md}\n\n${comparisonSection(comparison, result.months, result.currency.decimalPlaces)}`;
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
  if ((item.kind === "income" || item.kind === "transfer") && item.repeat) {
    // A repeating income or transfer covers [date, until ?? infinity]: overlap with [from, to].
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

const ITEMS_HEADER = "| id | tipo | fecha/meses | importe | estado | serie | descripción |\n|---|---|---|---:|---|---|---|";

function itemRow(i: Item, holidays: readonly string[]): string {
  const amount = amountLabel(i);
  const rng = (i.kind === "payment" || i.kind === "billAdjustment") && i.range ? ` [${i.range.min}–${i.range.max}]` : "";
  return `| ${i.id} | ${i.kind} | ${itemDateLabel(i)}${occurrencesLabel(i, holidays)} | ${amount}${rng}${installmentFeeLabel(i)} ${itemCurrency(i)}${scheduleLabel(i)} | ${i.status} | ${itemSeries(i)} | ${esc(itemLabel(i))} |`;
}

function itemsTable(items: Item[], holidays: readonly string[]): string {
  return `${ITEMS_HEADER}\n${items.map((i) => itemRow(i, holidays)).join("\n")}`;
}

/** Configured holidays; only read when some item needs them to place its occurrences. */
async function holidaysFor(client: EngineClient, items: Item[]): Promise<readonly string[]> {
  if (!items.some((i) => i.kind === "transfer" && i.repeat)) return [];
  return (await readConfig(client)).holidays;
}

export async function handleProjectionItemsList(
  ctx: ProjectionContext,
  params: ProjectionItemsListParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const doc = await loadScenarioView(client, params.scenario);
    const items = doc.items
      .filter((i) => !params.kind || i.kind === params.kind)
      .filter((i) => !params.status || i.status === params.status)
      .filter((i) => matchesDateFilter(i, params.from, params.to))
      .filter((i) => !params.series_id || (i.kind === "payment" && i.series?.id === params.series_id))
      .filter((i) => !params.category || ("category" in i && i.category === params.category))
      .filter((i) => !params.tax_period || (i.kind === "payment" && i.tax?.period === params.tax_period))
      .sort((a, b) => (itemMonth(a) + itemDateLabel(a)).localeCompare(itemMonth(b) + itemDateLabel(b)));

    const out: string[] = [];
    if (doc.note) out.push(`${doc.note[0]!.toUpperCase()}${doc.note.slice(1)}. El rev de abajo es el del escenario: úsalo como expected_rev con scenario="${params.scenario}".`);
    out.push(`rev: ${doc.rev}${doc.updatedAt ? ` (actualizado ${doc.updatedAt})` : ""} · ${items.length} de ${doc.items.length} items`);
    if (items.length > 0) out.push(itemsTable(items, await holidaysFor(client, items)));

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

/** Both accounts of a scheduled transfer must be active asset accounts that are not credit cards. */
async function checkTransferAccounts(client: EngineClient, item: TransferItem): Promise<void> {
  if (item.sourceAccountId === item.destinationAccountId) {
    throw new InvalidOperationError("La cuenta de origen y la de destino deben ser distintas. No se escribió nada.");
  }
  const config = await readConfig(client);
  const cards = new Set(config.accounts.cards.map((c) => c.accountId));
  const problems: string[] = [];
  for (const [role, id] of [
    ["origen", item.sourceAccountId],
    ["destino", item.destinationAccountId],
  ] as const) {
    let account: { type: string; name: string; active?: boolean; account_role?: string | null };
    try {
      const res = await client.get<{ data: { attributes: typeof account } }>(`/accounts/${encodeURIComponent(id)}`);
      account = res.data.attributes;
    } catch (error) {
      if (!(error instanceof FireflyApiError && error.status === 404)) throw error;
      problems.push(`la cuenta de ${role} ${id} no existe`);
      continue;
    }
    const name = `la cuenta de ${role} ${id} (${account.name})`;
    if (account.type !== "asset") problems.push(`${name} no es una cuenta de activo`);
    else if (account.active === false) problems.push(`${name} está inactiva`);
    else if (config.excludedAccountIds.includes(id)) problems.push(`${name} está excluida del saldo (excludedAccountIds)`);
    else if (account.account_role === "ccAsset" || cards.has(id)) {
      problems.push(`${name} es una tarjeta (sus pagos se ajustan con paymentOverrides en projection_config_update)`);
    }
  }
  if (problems.length > 0) {
    throw new InvalidOperationError(`Transferencia no válida: ${problems.join("; ")}. No se escribió nada.`);
  }
}

interface JournalSplit {
  transaction_journal_id: string | number;
  type: string;
  source_id: string | number;
  destination_id: string | number;
  date?: string;
}

/** Why a journal cannot pay a scheduled transfer (null = it can). The amount is not compared. */
function transferJournalProblem(item: TransferItem, journalId: string, split: JournalSplit | undefined): string | null {
  if (!split) return `no se pudo leer el journal ${journalId}`;
  if (split.type !== "transfer") return `el journal ${journalId} no es una transferencia (es ${split.type})`;
  const from = String(split.source_id);
  const to = String(split.destination_id);
  if (from !== item.sourceAccountId || to !== item.destinationAccountId) {
    return `el journal ${journalId} va de la cuenta ${from} a la ${to}, y el item es de la ${item.sourceAccountId} a la ${item.destinationAccountId}`;
  }
  return null;
}

/**
 * A call that replaces a repeating transfer of Base without its done marks keeps the stored ones.
 * Returns the item to save and the note for the answer; throws when the result is not valid.
 */
function keepPaidState(item: Item, stored: Item | undefined): { item: Item; note: string } {
  if (item.kind !== "transfer") return { item, note: "" };
  const next: TransferItem = { ...item };
  // An explicit empty list on a single transfer just discards the marks.
  if (!next.repeat && next.paidOccurrences?.length === 0) delete next.paidOccurrences;
  if (stored?.kind !== "transfer" || !stored.repeat) return { item: next, note: "" };
  const kept: string[] = [];
  if (item.paidOccurrences === undefined && stored.paidOccurrences?.length) {
    next.paidOccurrences = stored.paidOccurrences;
    kept.push("paidOccurrences");
  }
  if (item.paidJournals === undefined && stored.paidJournals?.length) {
    next.paidJournals = stored.paidJournals;
    kept.push("paidJournals");
  }
  if (kept.length === 0) return { item: next, note: "" };
  const check = ItemSchema.safeParse(next);
  if (!check.success) {
    throw new InvalidOperationError(
      `El item "${item.id}" no es válido al conservar las marcas guardadas (${kept.join(", ")}): ${zodDetail(check.error)}. ` +
        "Las marcas de meses hechos solo valen en una serie (repeat): mantén repeat, o envía paidOccurrences: [] y paidJournals: [] para descartarlas. No se escribió nada."
    );
  }
  return { item: next, note: `\nSe conservaron las marcas guardadas (${kept.join(", ")}).` };
}

export async function handleProjectionItemsUpsert(
  ctx: ProjectionContext,
  params: ProjectionItemsUpsertParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const now = nowIso();
    if (params.item.kind === "transfer") await checkTransferAccounts(client, params.item as TransferItem);
    if (!isBase(params.scenario)) {
      // Marks are only made in Base and the engine adds them to the scenario item: storing a copy here would keep a
      // month done in the scenario after Base unmarks it.
      const merged = keepPaidState(params.item as Item, undefined);
      const r = await applyInScenario(client, params.scenario!, { op: "upsert", item: merged.item }, params.expected_rev, now);
      const item = r.items.find((i) => i.id === params.item.id);
      return text(`Item guardado en ${r.note}. Nuevo rev: ${r.rev}${merged.note}\n\n${json(item)}`);
    }
    const doc = await readItems(client);
    const merged = keepPaidState(params.item as Item, doc.items.find((i) => i.id === params.item.id));
    const { doc: next } = applyItemsOperation(doc, { op: "upsert", item: merged.item }, { now });
    const saved = await writeItems(client, next, params.expected_rev, { now });
    const item = saved.items.find((i) => i.id === params.item.id);
    return text(`Item guardado. Nuevo rev: ${saved.rev}${merged.note}\n\n${json(item)}`);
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
    const now = nowIso();
    if (!isBase(params.scenario)) {
      const r = await applyInScenario(
        client,
        params.scenario!,
        { op: "replaceSeries", seriesId: params.series_id, items: params.items as Item[] },
        params.expected_rev,
        now
      );
      return text(
        `Serie "${params.series_id}" sustituida en ${r.note}: quitados ${r.removed.length}, añadidos ${params.items.length}. Nuevo rev: ${r.rev}`
      );
    }
    const doc = await readItems(client);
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

/**
 * Month of the occurrence of a repeating transfer that the journals made: the given one, or the one
 * deduced from the journal dates. Throws when it cannot be told.
 */
function transferOccurrenceMonth(
  item: TransferItem,
  journalIds: string[],
  splits: Map<string, JournalSplit | undefined>,
  occurrence: string | undefined,
  holidays: readonly string[]
): string {
  const ask = "Indica occurrence (YYYY-MM). No se escribió nada.";
  // A journal makes one occurrence: linked to another month, that month would stop being projected without being made.
  for (const journalId of journalIds) {
    const linked = item.paidOccurrences?.find((o) => o.journals.includes(journalId));
    if (linked && linked.month !== occurrence) {
      throw new InvalidOperationError(`El journal ${journalId} ya está vinculado a la ocurrencia ${linked.month}. No se escribió nada.`);
    }
  }
  if (occurrence !== undefined) {
    if (transferOccurrences(item, `${occurrence}-01`, `${occurrence}-31`, { holidays }).length === 0) {
      throw new InvalidOperationError(`La serie "${item.id}" no tiene ninguna ocurrencia en ${occurrence}. No se escribió nada.`);
    }
    return occurrence;
  }
  const months = new Map<string, string[]>();
  for (const journalId of journalIds) {
    const date = splits.get(journalId)?.date?.slice(0, 10);
    const nearest = date && DATE_RE.test(date) ? nearestPendingTransferOccurrence(item, date, { holidays }) : null;
    if (!nearest) {
      throw new InvalidOperationError(
        `No hay ninguna ocurrencia pendiente de "${item.id}" cerca de la fecha del journal ${journalId} (${date ?? "sin fecha"}). ${ask}`
      );
    }
    const month = nearest.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), journalId]);
  }
  if (months.size > 1) {
    const detail = [...months].map(([month, ids]) => `${ids.join(", ")} → ${month}`).join("; ");
    throw new InvalidOperationError(
      `Los journals corresponden a ocurrencias distintas (${detail}): marca cada una por separado. ${ask}`
    );
  }
  return [...months.keys()][0]!;
}

export async function handleProjectionItemsMarkPaid(
  ctx: ProjectionContext,
  params: ProjectionItemsMarkPaidParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const splits = new Map<string, JournalSplit | undefined>();
    for (const journalId of params.journal_ids) {
      try {
        const res = await client.get<{ data?: { attributes?: { transactions?: JournalSplit[] } } }>(
          `/transaction-journals/${encodeURIComponent(journalId)}`
        );
        // Firefly answers with the whole group: keep only the split of this journal.
        splits.set(
          journalId,
          res.data?.attributes?.transactions?.find((t) => String(t.transaction_journal_id) === journalId)
        );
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
    if (current?.kind === "transfer") {
      const problems = params.journal_ids.flatMap((j) => transferJournalProblem(current, j, splits.get(j)) ?? []);
      if (problems.length > 0) {
        return fail(`Error marking item as paid: ${problems.join("; ")}. No se escribió nada.`);
      }
      paidAmount = undefined;
    }
    const { holidays } = await readConfig(client);
    const series = current?.kind === "transfer" && current.repeat ? current : undefined;
    if (current && !series && params.occurrence !== undefined) {
      return fail("Error marking item as paid: occurrence solo se usa en una transferencia repetida. No se escribió nada.");
    }
    const occurrence = series
      ? transferOccurrenceMonth(series, params.journal_ids, splits, params.occurrence, holidays)
      : undefined;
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
        ...(occurrence !== undefined ? { occurrence } : {}),
      },
      { now, holidays }
    );
    const saved = await writeItems(client, next, params.expected_rev, { now });
    const item = saved.items.find((i) => i.id === params.id);
    const which = occurrence ? ` (ocurrencia ${occurrence} hecha)` : "";
    return text(`Item marcado${which}. Nuevo rev: ${saved.rev}\n\n${json(item)}`);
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
    if (!isBase(params.scenario)) {
      // Nothing to delete: do not write (same as Base). Resolve first to check.
      const view = await loadScenarioView(client, params.scenario);
      const exists =
        params.id !== undefined
          ? view.items.some((i) => i.id === params.id)
          : view.items.some((i) => i.kind === "payment" && i.series?.id === params.series_id);
      if (!exists) {
        return fail(
          params.id !== undefined
            ? `Error deleting projection items: no existe ningún item con id "${params.id}" en el escenario. No se escribió nada.`
            : `Error deleting projection items: no existe ninguna serie "${params.series_id}" en el escenario. No se escribió nada.`
        );
      }
      const r = await applyInScenario(
        client,
        params.scenario!,
        params.id !== undefined ? { op: "delete", id: params.id } : { op: "deleteSeries", seriesId: params.series_id! },
        params.expected_rev,
        nowIso()
      );
      return text(
        `Borrados ${r.removed.length} item(s) en ${r.note}: ${r.removed.map((i) => i.id).join(", ") || "(ninguno)"}. Nuevo rev: ${r.rev}`
      );
    }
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
    if (!isBase(params.scenario)) {
      const view = await loadScenarioView(engineClient(ctx), params.scenario);
      const out = exportItems({ version: 1, rev: view.rev, updatedAt: view.updatedAt, items: view.items }, params.format);
      return text(params.format === "markdown" ? `> ${view.note} (rev ${view.rev}, el que se usa como expected_rev)\n\n${out}` : out);
    }
    const doc = await readItems(engineClient(ctx));
    return text(exportItems(doc, params.format));
  } catch (error) {
    return projectionError("exporting projection items", error);
  }
}

// ─── Scenarios ────────────────────────────────────────────────────────────────

export async function handleProjectionScenariosList(ctx: ProjectionContext): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const index = await readScenarioIndex(client);
    if (index.scenarios.length === 0) return text("(sin escenarios) Crea uno con projection_scenario_create.");
    const rows: string[] = [];
    for (const e of index.scenarios) {
      const d = await scenarioDiff(client, e.id);
      rows.push(
        `| ${e.id} | ${esc(e.name)} | ${esc(originLabel(index, e))} | ${d.upserts.length + d.removedIds.length} | ${e.updatedAt} |`
      );
    }
    return text(
      `${index.scenarios.length} escenario(s)\n\n| id | nombre | parte de | cambios | actualizado |\n|---|---|---|---:|---|\n${rows.join("\n")}\n\n` +
        "cambios = ítems añadidos o modificados + ítems quitados respecto a su origen."
    );
  } catch (error) {
    return projectionError("listing projection scenarios", error);
  }
}

export async function handleProjectionScenarioCreate(
  ctx: ProjectionContext,
  params: ProjectionScenarioCreateParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const from = params.from ?? "base";
    const entry = await createScenario(client, { name: params.name, from }, { now: nowIso() });
    const index = await readScenarioIndex(client);
    return text(
      `Escenario creado: ${entry.id} ("${entry.name}"), parte de ${originLabel(index, entry)}. ` +
        `Úsalo con scenario="${entry.id}" en projection_items_* y projection_get (empieza con rev 0 en projection_items_list).`
    );
  } catch (error) {
    return projectionError("creating projection scenario", error);
  }
}

export async function handleProjectionScenarioRename(
  ctx: ProjectionContext,
  params: ProjectionScenarioRenameParams
): Promise<CallToolResult> {
  try {
    const entry = await renameScenario(engineClient(ctx), params.id, params.name, { now: nowIso() });
    return text(`Escenario ${entry.id} renombrado a "${entry.name}".`);
  } catch (error) {
    return projectionError("renaming projection scenario", error);
  }
}

export async function handleProjectionScenarioDelete(
  ctx: ProjectionContext,
  params: ProjectionScenarioDeleteParams
): Promise<CallToolResult> {
  try {
    await deleteScenario(engineClient(ctx), params.id, { now: nowIso() });
    return text(`Escenario ${params.id} borrado.`);
  } catch (error) {
    return projectionError("deleting projection scenario", error);
  }
}

export async function handleProjectionScenarioDiff(
  ctx: ProjectionContext,
  params: ProjectionScenarioDiffParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const index = await readScenarioIndex(client);
    const entry = findScenario(index, params.id);
    const d = await scenarioDiff(client, entry.id);
    const added = d.upserts.filter((u) => u.change === "added").map((u) => u.item);
    const modified = d.upserts.filter((u) => u.change === "modified").map((u) => u.item);
    const holidays = await holidaysFor(client, [...added, ...modified]);
    const out: string[] = [
      `Diferencias de ${scenarioNote(index, entry)} respecto a ${originLabel(index, entry)}: ${added.length} añadido(s), ${modified.length} modificado(s), ${d.removedIds.length} quitado(s).`,
    ];
    out.push(`### Añadidos\n\n${added.length > 0 ? itemsTable(added, holidays) : "(ninguno)"}`);
    out.push(`### Modificados\n\n${modified.length > 0 ? itemsTable(modified, holidays) : "(ninguno)"}`);
    out.push(`### Quitados\n\n${d.removedIds.length > 0 ? d.removedIds.map((id) => `- ${id}`).join("\n") : "(ninguno)"}`);
    return text(out.join("\n\n"));
  } catch (error) {
    return projectionError("diffing projection scenario", error);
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

// ─── Notes and reminders handlers ─────────────────────────────────────────────

const LIST_TOOL = "projection_annotations_list";

/** Validates the scope and returns its id and a readable label. */
async function annotationScope(client: EngineClient, scenario: string | undefined): Promise<{ id: string; label: string }> {
  if (isBase(scenario)) return { id: "base", label: "Base" };
  const entry = findScenario(await readScenarioIndex(client), scenario!);
  return { id: entry.id, label: `escenario "${entry.name}" (${entry.id})` };
}

/** Lower-case slug from a text (accents removed), unique among `taken`. */
export function reminderSlug(text: string, taken: Set<string>): string {
  const base =
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/, "") || "recordatorio";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

function requireReminder(doc: { reminders: Reminder[] }, id: string): void {
  if (!doc.reminders.some((r) => r.id === id)) {
    const known = doc.reminders.map((r) => r.id).join(", ") || "(ninguno)";
    throw new InvalidOperationError(`No existe el recordatorio "${id}" en este ámbito. Recordatorios: ${known}. Usa ${LIST_TOOL}`);
  }
}

/** Reads the scope's document, applies the operation and saves it with the optimistic rev. */
async function applyAnnotations(
  ctx: ProjectionContext,
  scenario: string | undefined,
  expectedRev: number,
  build: (doc: Awaited<ReturnType<typeof readAnnotations>>) => AnnotationsOperation
) {
  const client = engineClient(ctx);
  const scope = await annotationScope(client, scenario);
  const doc = await readAnnotations(client, scope.id);
  if (doc.rev !== expectedRev) throw new RevConflictError(expectedRev, doc.rev);
  const { doc: next } = applyAnnotationsOperation(doc, build(doc), { now: nowIso() });
  const saved = await writeAnnotations(client, scope.id, next, expectedRev, { now: next.updatedAt });
  return { scope, saved };
}

export async function handleProjectionAnnotationsList(
  ctx: ProjectionContext,
  params: ProjectionAnnotationsListParams
): Promise<CallToolResult> {
  try {
    const client = engineClient(ctx);
    const scope = await annotationScope(client, params.scenario);
    const chain = await resolveAnnotationsChain(client, scope.id);
    const doc = await readAnnotations(client, scope.id);
    const inherited = chain.filter((c) => c.scopeId !== scope.id && (c.note.trim() !== "" || c.reminders.length > 0));
    const parts = [
      `# Notas y recordatorios de ${scope.label}`,
      `rev: ${doc.rev} (úsalo como expected_rev con scenario="${scope.id}") · actualizado: ${doc.updatedAt || "—"}`,
      `## Nota propia\n\n${doc.note === "" ? "(sin nota)" : doc.note}`,
      `## Recordatorios propios (${doc.reminders.length})\n\n${doc.reminders.length === 0 ? "(ninguno)" : json(doc.reminders)}`,
      `## Heredado de la cadena de orígenes (solo lectura aquí; se edita con scenario=<id de origen>)`,
    ];
    if (inherited.length === 0) parts.push("(nada heredado)");
    else {
      for (const c of inherited) {
        parts.push(
          `### ${c.scopeName} (${c.scopeId})\n\nNota: ${c.note.trim() === "" ? "(sin nota)" : c.note}\n\nRecordatorios: ${
            c.reminders.length === 0 ? "(ninguno)" : json(c.reminders)
          }`
        );
      }
    }
    return text(parts.join("\n\n"));
  } catch (error) {
    return projectionError("listing projection annotations", error, LIST_TOOL);
  }
}

export async function handleProjectionNoteSet(
  ctx: ProjectionContext,
  params: ProjectionNoteSetParams
): Promise<CallToolResult> {
  try {
    const { scope, saved } = await applyAnnotations(ctx, params.scenario, params.expected_rev, () => ({
      op: "setNote",
      text: params.text,
    }));
    return text(
      `${saved.note === "" ? "Nota borrada" : "Nota guardada"} en ${scope.label}. Nuevo rev: ${saved.rev}` +
        (saved.note === "" ? "" : `\n\n${saved.note}`)
    );
  } catch (error) {
    return projectionError("setting projection note", error, LIST_TOOL);
  }
}

export async function handleProjectionReminderUpsert(
  ctx: ProjectionContext,
  params: ProjectionReminderUpsertParams
): Promise<CallToolResult> {
  try {
    const { scope, saved } = await applyAnnotations(ctx, params.scenario, params.expected_rev, (doc) => ({
      op: "upsertReminder",
      reminder: {
        ...params.reminder,
        id: params.reminder.id ?? reminderSlug(params.reminder.text, new Set(doc.reminders.map((r) => r.id))),
      },
    }));
    const id = params.reminder.id ?? saved.reminders[saved.reminders.length - 1]!.id;
    const reminder: Reminder | undefined = saved.reminders.find((r) => r.id === id);
    return text(`Recordatorio guardado en ${scope.label}. Nuevo rev: ${saved.rev}\n\n${json(reminder)}`);
  } catch (error) {
    return projectionError("upserting projection reminder", error, LIST_TOOL);
  }
}

export async function handleProjectionReminderDismiss(
  ctx: ProjectionContext,
  params: ProjectionReminderDismissParams
): Promise<CallToolResult> {
  try {
    const { scope, saved } = await applyAnnotations(ctx, params.scenario, params.expected_rev, (doc) => {
      requireReminder(doc, params.id);
      return {
        op: "dismissReminder",
        id: params.id,
        ...(params.item_id !== undefined ? { itemId: params.item_id } : {}),
      };
    });
    return text(
      `Recordatorio ${params.id} descartado${params.item_id ? ` (pago ${params.item_id})` : ""} en ${scope.label}. Nuevo rev: ${saved.rev}\n\n${json(
        saved.reminders.find((r) => r.id === params.id)
      )}`
    );
  } catch (error) {
    return projectionError("dismissing projection reminder", error, LIST_TOOL);
  }
}

export async function handleProjectionReminderDelete(
  ctx: ProjectionContext,
  params: ProjectionReminderDeleteParams
): Promise<CallToolResult> {
  try {
    const { scope, saved } = await applyAnnotations(ctx, params.scenario, params.expected_rev, (doc) => {
      requireReminder(doc, params.id);
      return { op: "deleteReminder", id: params.id };
    });
    return text(`Recordatorio ${params.id} borrado de ${scope.label}. Nuevo rev: ${saved.rev}`);
  } catch (error) {
    return projectionError("deleting projection reminder", error, LIST_TOOL);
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
export const projectionScenariosListAnnotations = {
  title: "List Projection Scenarios",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionScenarioCreateAnnotations = {
  title: "Create Projection Scenario",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const projectionScenarioRenameAnnotations = {
  title: "Rename Projection Scenario",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionScenarioDeleteAnnotations = {
  title: "Delete Projection Scenario",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: true,
};
export const projectionScenarioDiffAnnotations = {
  title: "Diff Projection Scenario",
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
export const projectionAnnotationsListAnnotations = {
  title: "List Projection Notes and Reminders",
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionNoteSetAnnotations = {
  title: "Set Projection Note",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionReminderUpsertAnnotations = {
  title: "Upsert Projection Reminder",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionReminderDismissAnnotations = {
  title: "Dismiss Projection Reminder",
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const projectionReminderDeleteAnnotations = {
  title: "Delete Projection Reminder",
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: true,
};

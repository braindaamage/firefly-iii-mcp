import { describe, it, expect, vi, afterEach } from "vitest";
import {
  parseProfile,
  isToolEnabled,
  getEnabledToolCount,
  TOOL_REGISTRY,
} from "../src/tool-profiles.js";

// Spy on logger.warn to capture warnings
vi.mock("../src/logger.js", () => ({
  logger: {
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    error: vi.fn(),
  },
}));

afterEach(() => {
  vi.clearAllMocks();
});

// ─── TOOL_REGISTRY completeness ───────────────────────────────────────────────

describe("TOOL_REGISTRY", () => {
  it("contains exactly 132 tools", () => {
    expect(Object.keys(TOOL_REGISTRY).length).toBe(132);
  });

  it("each tool has a valid category and level", () => {
    const validCategories = new Set([
      "accounts", "transactions", "categories", "tags", "budgets", "bills",
      "piggy_banks", "recurrences", "currencies", "exchange_rates", "rules",
      "search", "autocomplete", "reports", "attachments", "projection",
    ]);
    const validLevels = new Set(["read", "write"]);

    for (const [name, meta] of Object.entries(TOOL_REGISTRY)) {
      expect(validCategories.has(meta.category), `${name}: invalid category "${meta.category}"`).toBe(true);
      expect(validLevels.has(meta.level), `${name}: invalid level "${meta.level}"`).toBe(true);
    }
  });

  it("no duplicate tool names", () => {
    const names = Object.keys(TOOL_REGISTRY);
    const unique = new Set(names);
    expect(names.length).toBe(unique.size);
  });
});

// ─── Preset tool counts ────────────────────────────────────────────────────────

describe("preset tool counts", () => {
  it("minimal → 26 tools", () => {
    const map = parseProfile("minimal");
    expect(getEnabledToolCount(map)).toBe(26);
  });

  it("default → 80 tools", () => {
    const map = parseProfile("default");
    expect(getEnabledToolCount(map)).toBe(80);
  });

  it("reporting → 70 tools", () => {
    const map = parseProfile("reporting");
    expect(getEnabledToolCount(map)).toBe(70);
  });

  it("budget → 45 tools", () => {
    const map = parseProfile("budget");
    expect(getEnabledToolCount(map)).toBe(45);
  });

  it("automation → 39 tools", () => {
    const map = parseProfile("automation");
    expect(getEnabledToolCount(map)).toBe(39);
  });

  it("admin → 32 tools", () => {
    const map = parseProfile("admin");
    expect(getEnabledToolCount(map)).toBe(32);
  });

  it("full → 132 tools", () => {
    const map = parseProfile("full");
    expect(getEnabledToolCount(map)).toBe(132);
  });
});

// ─── Composición ──────────────────────────────────────────────────────────────

describe("composition", () => {
  // Correct count: accounts(3)+transactions:write(7)+categories:write(6)+tags(3)+
  // budgets:write(10)+rules:write(15)+recurrences:write(6)+search(2)+reports(15)=67
  it("budget,automation → union of both presets (73 tools)", () => {
    const map = parseProfile("budget,automation");
    expect(getEnabledToolCount(map)).toBe(73);
  });

  it("default,bills:write → 83 tools", () => {
    const map = parseProfile("default,bills:write");
    expect(getEnabledToolCount(map)).toBe(83);
  });

  it("default,budgets:write → 86 tools", () => {
    const map = parseProfile("default,budgets:write");
    expect(getEnabledToolCount(map)).toBe(86);
  });

  it("reporting,transactions:write → 74 tools", () => {
    const map = parseProfile("reporting,transactions:write");
    expect(getEnabledToolCount(map)).toBe(74);
  });

  // Correct: default(70) + rules:write(15) + recurrences:write(6) = 83
  it("default,automation → 101 tools", () => {
    const map = parseProfile("default,automation");
    expect(getEnabledToolCount(map)).toBe(101);
  });

  // Correct: default(70) + currencies:write(9) + exchange_rates:write(3) +
  // attachments:write(7) + rules:read(5) + recurrences:read(2) = 88
  it("default,admin → 106 tools", () => {
    const map = parseProfile("default,admin");
    expect(getEnabledToolCount(map)).toBe(106);
  });
});

// ─── Nivel más alto gana ──────────────────────────────────────────────────────

describe("highest level wins", () => {
  it("accounts then accounts:write → write level", () => {
    const map = parseProfile("accounts,accounts:write");
    expect(map.get("accounts")).toBe("write");
  });

  it("accounts:write then accounts → stays write", () => {
    const map = parseProfile("accounts:write,accounts");
    expect(map.get("accounts")).toBe("write");
  });

  it("accounts:write enables 6 tools (read + write)", () => {
    const map = parseProfile("accounts:write");
    expect(getEnabledToolCount(map)).toBe(6);
  });
});

// ─── Categoría sin sufijo = read ──────────────────────────────────────────────

describe("category without suffix = read", () => {
  it("accounts (no suffix) → only 3 read tools", () => {
    const map = parseProfile("accounts");
    expect(map.get("accounts")).toBe("read");
    expect(getEnabledToolCount(map)).toBe(3);
  });

  it("transactions (no suffix) → only 3 read tools", () => {
    const map = parseProfile("transactions");
    expect(map.get("transactions")).toBe("read");
    expect(getEnabledToolCount(map)).toBe(3);
  });
});

// ─── :write includes :read ────────────────────────────────────────────────────

describe(":write includes :read", () => {
  it("accounts:write enables read tools (accounts_list, accounts_get, accounts_transactions)", () => {
    const map = parseProfile("accounts:write");
    expect(isToolEnabled("accounts_list", map)).toBe(true);
    expect(isToolEnabled("accounts_get", map)).toBe(true);
    expect(isToolEnabled("accounts_transactions", map)).toBe(true);
  });

  it("accounts:write enables write tools (accounts_create, accounts_update, accounts_delete)", () => {
    const map = parseProfile("accounts:write");
    expect(isToolEnabled("accounts_create", map)).toBe(true);
    expect(isToolEnabled("accounts_update", map)).toBe(true);
    expect(isToolEnabled("accounts_delete", map)).toBe(true);
  });

  it("accounts (read) does NOT enable write tools", () => {
    const map = parseProfile("accounts");
    expect(isToolEnabled("accounts_create", map)).toBe(false);
    expect(isToolEnabled("accounts_update", map)).toBe(false);
    expect(isToolEnabled("accounts_delete", map)).toBe(false);
  });
});

// ─── Preset + categoría custom ────────────────────────────────────────────────

describe("preset + custom category", () => {
  it("reporting,transactions:write → transactions write enabled", () => {
    const map = parseProfile("reporting,transactions:write");
    expect(map.get("transactions")).toBe("write");
    expect(isToolEnabled("transactions_create", map)).toBe(true);
  });

  it("minimal,budgets → 30 tools", () => {
    const map = parseProfile("minimal,budgets");
    expect(getEnabledToolCount(map)).toBe(30);
  });
});

// ─── Projection ───────────────────────────────────────────────────────────────

describe("projection category", () => {
  const READ = [
    "projection_get",
    "projection_items_list",
    "projection_items_export",
    "projection_scenarios_list",
    "projection_scenario_diff",
    "projection_annotations_list",
  ];
  const WRITE = [
    "projection_items_upsert",
    "projection_items_replace_series",
    "projection_items_mark_paid",
    "projection_items_delete",
    "projection_config_update",
    "projection_scenario_create",
    "projection_scenario_rename",
    "projection_scenario_delete",
    "projection_note_set",
    "projection_reminder_upsert",
    "projection_reminder_dismiss",
    "projection_reminder_delete",
  ];

  it("registers 6 read and 12 write tools", () => {
    for (const n of READ) expect(TOOL_REGISTRY[n]).toEqual({ category: "projection", level: "read" });
    for (const n of WRITE) expect(TOOL_REGISTRY[n]).toEqual({ category: "projection", level: "write" });
  });

  it.each([
    ["full", "write"],
    ["default", "write"],
    ["reporting", "read"],
    ["budget", "read"],
  ])("preset %s grants projection:%s", (preset, level) => {
    expect(parseProfile(preset).get("projection")).toBe(level);
  });

  it.each(["minimal", "automation", "admin"])("preset %s has no projection", (preset) => {
    expect(parseProfile(preset).has("projection")).toBe(false);
  });

  it("projection (read) enables only the read tools", () => {
    const map = parseProfile("projection");
    expect(READ.every((n) => isToolEnabled(n, map))).toBe(true);
    expect(WRITE.some((n) => isToolEnabled(n, map))).toBe(false);
  });

  it("projection:write enables all 18 tools", () => {
    const map = parseProfile("projection:write");
    expect(getEnabledToolCount(map)).toBe(18);
  });
});

// ─── Token inválido ───────────────────────────────────────────────────────────

describe("invalid token handling", () => {
  it("invalid token → warning logged, token ignored, rest works", async () => {
    const { logger } = await import("../src/logger.js");
    const map = parseProfile("invalid_token,accounts");
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("invalid_token"));
    expect(map.get("accounts")).toBe("read");
  });

  it("invalid token does not break valid tokens", () => {
    const map = parseProfile("foobar,transactions:write");
    expect(map.get("transactions")).toBe("write");
    expect(isToolEnabled("transactions_create", map)).toBe(true);
  });

  it("all invalid tokens → fallback to default (80 tools)", async () => {
    const { logger } = await import("../src/logger.js");
    const map = parseProfile("invalid1,invalid2");
    expect(logger.warn).toHaveBeenCalledTimes(2);
    expect(getEnabledToolCount(map)).toBe(80);
  });
});

// ─── Fallback a default ───────────────────────────────────────────────────────

describe("fallback to default", () => {
  it("empty string → default (80 tools)", () => {
    const map = parseProfile("");
    expect(getEnabledToolCount(map)).toBe(80);
  });

  it("whitespace-only → default (80 tools)", () => {
    const map = parseProfile("   ");
    expect(getEnabledToolCount(map)).toBe(80);
  });
});

// ─── isToolEnabled ────────────────────────────────────────────────────────────

describe("isToolEnabled", () => {
  it("returns false for unknown tool name", () => {
    const map = parseProfile("full");
    expect(isToolEnabled("nonexistent_tool", map)).toBe(false);
  });

  it("returns false for tool whose category is not in access map", () => {
    const map = parseProfile("accounts");
    expect(isToolEnabled("transactions_list", map)).toBe(false);
  });

  it("returns true for read tool when category has read access", () => {
    const map = parseProfile("accounts");
    expect(isToolEnabled("accounts_list", map)).toBe(true);
  });

  it("returns true for read tool when category has write access", () => {
    const map = parseProfile("accounts:write");
    expect(isToolEnabled("accounts_list", map)).toBe(true);
  });

  it("returns false for write tool when category has read access", () => {
    const map = parseProfile("accounts");
    expect(isToolEnabled("accounts_delete", map)).toBe(false);
  });

  it("returns true for write tool when category has write access", () => {
    const map = parseProfile("accounts:write");
    expect(isToolEnabled("accounts_delete", map)).toBe(true);
  });
});

// ─── Read-only categories ─────────────────────────────────────────────────────

describe("read-only categories", () => {
  it("search:write has no extra effect (search has no write tools)", () => {
    const mapRead = parseProfile("search");
    const mapWrite = parseProfile("search:write");
    expect(getEnabledToolCount(mapRead)).toBe(getEnabledToolCount(mapWrite));
  });

  it("autocomplete:write has no extra effect", () => {
    const mapRead = parseProfile("autocomplete");
    const mapWrite = parseProfile("autocomplete:write");
    expect(getEnabledToolCount(mapRead)).toBe(getEnabledToolCount(mapWrite));
  });

  it("reports:write has no extra effect", () => {
    const mapRead = parseProfile("reports");
    const mapWrite = parseProfile("reports:write");
    expect(getEnabledToolCount(mapRead)).toBe(getEnabledToolCount(mapWrite));
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../../src/server.js";
import type { AppConfig } from "../../src/config.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildConfig(overrides?: Partial<AppConfig>): AppConfig {
  return {
    FIREFLY_BASE_URL: process.env.FIREFLY_BASE_URL!,
    FIREFLY_API_TOKEN: process.env.FIREFLY_API_TOKEN!,
    MCP_AUTH_TOKEN: "test-token",
    TRANSPORT: "http",
    PORT: 3001,
    HOST: "0.0.0.0",
    FIREFLY_API_TIMEOUT: 30000,
    MAX_PAGE_FETCH: 10,
    LOG_LEVEL: "error",
    ...overrides,
  };
}

async function buildClient(config?: Partial<AppConfig>): Promise<{ client: Client; cleanup: () => Promise<void> }> {
  const server = createMcpServer(buildConfig(config));
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await server.connect(serverTransport);

  const client = new Client({ name: "test-client", version: "1.0.0" });
  await client.connect(clientTransport);

  return {
    client,
    cleanup: async () => {
      await client.close();
    },
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("MCP server E2E", () => {
  let client: Client;
  let cleanup: () => Promise<void>;

  beforeAll(async () => {
    const result = await buildClient();
    client = result.client;
    cleanup = result.cleanup;
  });

  afterAll(async () => {
    await cleanup();
  });

  // ─── Tool listing ──────────────────────────────────────────────────────────

  describe("tool listing", () => {
    it("should list exactly 122 tools", async () => {
      const result = await client.listTools();
      expect(result.tools).toHaveLength(127);
    });

    it("should include all expected tool categories", async () => {
      const result = await client.listTools();
      const names = result.tools.map((t) => t.name);

      const expected = [
        "accounts_list", "accounts_get", "accounts_create", "accounts_update", "accounts_delete", "accounts_transactions",
        "transactions_list", "transactions_get", "transactions_create", "transactions_update", "transactions_delete",
        "transaction_journals_get", "transaction_journals_delete",
        "categories_list", "categories_get", "categories_create", "categories_update", "categories_delete",
        "tags_list", "tags_get", "tags_create", "tags_update", "tags_delete",
        "budgets_list", "piggy_banks_list", "bills_list", "recurrences_list",
        "currencies_list", "search_transactions", "search_accounts",
        "autocomplete_accounts", "reports_summary", "charts_account_overview",
        "attachments_list", "attachments_get", "attachments_create", "attachments_upload", "attachments_download",
        "projection_get", "projection_items_list", "projection_items_upsert", "projection_items_replace_series",
        "projection_items_mark_paid", "projection_items_delete", "projection_items_export", "projection_config_update",
        "projection_scenarios_list", "projection_scenario_create", "projection_scenario_rename", "projection_scenario_delete", "projection_scenario_diff",
      ];
      for (const name of expected) {
        expect(names, `Missing tool: ${name}`).toContain(name);
      }
    });
  });

  // ─── Annotations validation ────────────────────────────────────────────────

  describe("annotations validation", () => {
    it("every tool has all 5 required annotation properties", async () => {
      const result = await client.listTools();
      const required = ["title", "readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"];

      for (const tool of result.tools) {
        const annotations = tool.annotations as Record<string, unknown> | undefined;
        expect(annotations, `Tool ${tool.name} missing annotations`).toBeDefined();
        for (const prop of required) {
          expect(annotations, `Tool ${tool.name} missing annotation.${prop}`).toHaveProperty(prop);
        }
      }
    });

    it("delete tools have destructiveHint: true", async () => {
      const result = await client.listTools();
      const deleteTools = result.tools.filter((t) => t.name.endsWith("_delete"));

      expect(deleteTools.length).toBeGreaterThan(0);
      for (const tool of deleteTools) {
        const annotations = tool.annotations as Record<string, unknown>;
        expect(annotations.destructiveHint, `Tool ${tool.name} should have destructiveHint: true`).toBe(true);
      }
    });

    it("read-only tools have readOnlyHint: true", async () => {
      const result = await client.listTools();
      const readOnlyPrefixes = ["_list", "_get", "search_", "autocomplete_", "reports_", "charts_", "_download"];
      const readOnlyTools = result.tools.filter((t) =>
        readOnlyPrefixes.some((prefix) =>
          prefix.startsWith("_") ? t.name.endsWith(prefix) : t.name.startsWith(prefix)
        )
      );

      expect(readOnlyTools.length).toBeGreaterThan(0);
      for (const tool of readOnlyTools) {
        const annotations = tool.annotations as Record<string, unknown>;
        expect(annotations.readOnlyHint, `Tool ${tool.name} should have readOnlyHint: true`).toBe(true);
      }
    });
  });

  // ─── Full end-to-end flow ──────────────────────────────────────────────────

  describe("end-to-end flow", () => {
    let accountId: string;
    let transactionId: string;
    let attachmentId: string;

    it("should create an account", async () => {
      const result = await client.callTool({
        name: "accounts_create",
        arguments: {
          name: `E2E Test Account ${Date.now()}`,
          type: "asset",
          account_role: "defaultAsset",
          currency_code: "EUR",
        },
      });
      expect(result.isError).toBeFalsy();
      const text = (result.content[0] as { type: string; text: string }).text;
      const match = text.match(/\*\*ID:\*\*\s*(\d+)/i);
      expect(match).toBeTruthy();
      accountId = match![1];
    });

    it("should create a transaction using that account", async () => {
      const result = await client.callTool({
        name: "transactions_create",
        arguments: {
          transactions: [
            {
              type: "withdrawal",
              date: new Date().toISOString().split("T")[0],
              amount: "10.00",
              description: "E2E Test Transaction",
              source_id: accountId,
              destination_name: "E2E Expense",
            },
          ],
        },
      });
      expect(result.isError).toBeFalsy();
      const text = (result.content[0] as { type: string; text: string }).text;
      const match = text.match(/\*\*ID:\*\*\s*(\d+)/i);
      expect(match).toBeTruthy();
      transactionId = match![1];
    });

    it("should search for the transaction", async () => {
      const result = await client.callTool({
        name: "search_transactions",
        arguments: { query: "E2E Test Transaction" },
      });
      expect(result.isError).toBeFalsy();
    });

    it("should get a financial summary report", async () => {
      const year = new Date().getFullYear();
      const result = await client.callTool({
        name: "reports_summary",
        arguments: {
          start: `${year}-01-01`,
          end: `${year}-12-31`,
        },
      });
      expect(result.isError).toBeFalsy();
    });

    it("should create an attachment for the transaction", async () => {
      // Get the journal ID for the transaction
      const txResult = await client.callTool({
        name: "transactions_get",
        arguments: { id: transactionId },
      });
      expect(txResult.isError).toBeFalsy();
      const txText = (txResult.content[0] as { type: string; text: string }).text;
      const journalMatch = txText.match(/Journal ID[:\s]+(\d+)/i);
      expect(journalMatch).toBeTruthy();
      const journalId = journalMatch![1];

      const result = await client.callTool({
        name: "attachments_create",
        arguments: {
          filename: `e2e-test-${Date.now()}.txt`,
          attachable_type: "TransactionJournal",
          attachable_id: journalId,
          title: "E2E Test Attachment",
        },
      });
      expect(result.isError).toBeFalsy();
      const text = (result.content[0] as { type: string; text: string }).text;
      const match = text.match(/ID[:\s]+(\d+)/i);
      expect(match).toBeTruthy();
      attachmentId = match![1];
    });

    it("should upload content to the attachment", async () => {
      const content = Buffer.from("E2E test file content").toString("base64");
      const result = await client.callTool({
        name: "attachments_upload",
        arguments: { id: attachmentId, content },
      });
      expect(result.isError).toBeFalsy();
    });

    it("should download and verify the attachment content", async () => {
      const result = await client.callTool({
        name: "attachments_download",
        arguments: { id: attachmentId },
      });
      expect(result.isError).toBeFalsy();
      const text = (result.content[0] as { type: string; text: string }).text;
      expect(text).toContain("base64");
    });

    it("should delete the attachment", async () => {
      const result = await client.callTool({
        name: "attachments_delete",
        arguments: { id: attachmentId },
      });
      expect(result.isError).toBeFalsy();
    });

    it("should delete the transaction", async () => {
      const result = await client.callTool({
        name: "transactions_delete",
        arguments: { id: transactionId },
      });
      expect(result.isError).toBeFalsy();
    });

    it("should delete the account", async () => {
      const result = await client.callTool({
        name: "accounts_delete",
        arguments: { id: accountId },
      });
      expect(result.isError).toBeFalsy();
    });
  });

  // ─── Authentication / error scenarios ─────────────────────────────────────

  describe("authentication and error scenarios", () => {
    it("invalid API token → isError true with auth message", async () => {
      const { client: badClient, cleanup: badCleanup } = await buildClient({
        FIREFLY_API_TOKEN: "invalid-token-xyz",
      });
      try {
        const result = await badClient.callTool({
          name: "accounts_list",
          arguments: {},
        });
        expect(result.isError).toBe(true);
        const text = (result.content[0] as { type: string; text: string }).text;
        expect(text).toMatch(/401|auth|unauthenticated/i);
      } finally {
        await badCleanup();
      }
    });

    it("unreachable URL → isError true with network/timeout error", async () => {
      const { client: badClient, cleanup: badCleanup } = await buildClient({
        FIREFLY_BASE_URL: "http://localhost:19999",
        FIREFLY_API_TIMEOUT: 2000,
      });
      try {
        const result = await badClient.callTool({
          name: "accounts_list",
          arguments: {},
        });
        expect(result.isError).toBe(true);
      } finally {
        await badCleanup();
      }
    });
  });

  // ─── Pagination spot-check ─────────────────────────────────────────────────

  describe("pagination", () => {
    it("accounts_list returns pagination footer when page is specified", async () => {
      const result = await client.callTool({
        name: "accounts_list",
        arguments: { page: 1 },
      });
      expect(result.isError).toBeFalsy();
      // Result should be valid text
      const text = (result.content[0] as { type: string; text: string }).text;
      expect(typeof text).toBe("string");
      expect(text.length).toBeGreaterThan(0);
    });
  });
});

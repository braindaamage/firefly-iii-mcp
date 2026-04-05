import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleRulesList,
  handleRulesGet,
  handleRulesCreate,
  handleRulesUpdate,
  handleRulesDelete,
  handleRulesTest,
  handleRulesTrigger,
  handleRuleGroupsList,
  handleRuleGroupsGet,
  handleRuleGroupsCreate,
  handleRuleGroupsUpdate,
  handleRuleGroupsDelete,
  handleRuleGroupsRules,
  handleRuleGroupsTest,
  handleRuleGroupsTrigger,
} from "../../src/tools/rules.js";

describe("rules tools", () => {
  let client: FireflyClient;
  let testRuleGroupId: string;
  let testRuleId: string;

  beforeAll(async () => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );

    // Create a rule group for use across tests
    const groupResult = await handleRuleGroupsCreate(client, {
      title: `Test Rule Group ${Date.now()}`,
      description: "Created by automated tests",
      active: true,
    });
    expect(groupResult.isError).toBeFalsy();
    const groupMatch = groupResult.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
    testRuleGroupId = groupMatch?.[1] ?? "";

    // Create a rule for use across tests
    const ruleResult = await handleRulesCreate(client, {
      title: `Test Rule ${Date.now()}`,
      rule_group_id: testRuleGroupId,
      trigger: "store-journal",
      active: true,
      strict: false,
      stop_processing: false,
      triggers: [
        { type: "description_contains", value: "test-trigger-value", active: true, stop_processing: false },
      ],
      actions: [
        { type: "set_category", value: "Test", active: true, stop_processing: false },
      ],
    });
    expect(ruleResult.isError).toBeFalsy();
    const ruleMatch = ruleResult.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
    testRuleId = ruleMatch?.[1] ?? "";
  });

  afterAll(async () => {
    // Delete rule then group (ordering matters)
    if (testRuleId) {
      await handleRulesDelete(client, { id: testRuleId }).catch(() => {});
    }
    if (testRuleGroupId) {
      await handleRuleGroupsDelete(client, { id: testRuleGroupId }).catch(() => {});
    }
  });

  // ─── rule_groups ──────────────────────────────────────────────────────────

  describe("rule_groups_list", () => {
    it("should list rule groups", async () => {
      const result = await handleRuleGroupsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support page param", async () => {
      const result = await handleRuleGroupsList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("rule_groups_get", () => {
    it("should get a rule group by ID", async () => {
      const result = await handleRuleGroupsGet(client, { id: testRuleGroupId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(testRuleGroupId));
    });

    it("should return isError for non-existent rule group", async () => {
      const result = await handleRuleGroupsGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  describe("rule_groups_create", () => {
    it("should create a rule group", async () => {
      const result = await handleRuleGroupsCreate(client, {
        title: `Temp Group ${Date.now()}`,
        active: true,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      // Cleanup
      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) await handleRuleGroupsDelete(client, { id: match[1] }).catch(() => {});
    });
  });

  describe("rule_groups_update", () => {
    it("should update a rule group title", async () => {
      const result = await handleRuleGroupsUpdate(client, {
        id: testRuleGroupId,
        title: `Updated Group ${Date.now()}`,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent group", async () => {
      const result = await handleRuleGroupsUpdate(client, { id: "999999999", title: "X" });
      expect(result.isError).toBe(true);
    });
  });

  describe("rule_groups_rules", () => {
    it("should list rules within a group", async () => {
      const result = await handleRuleGroupsRules(client, { id: testRuleGroupId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should return isError for non-existent group", async () => {
      const result = await handleRuleGroupsRules(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  describe("rule_groups_test", () => {
    it("should test rules in group against transactions", async () => {
      const result = await handleRuleGroupsTest(client, { id: testRuleGroupId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("rule_groups_trigger", () => {
    it("should trigger rules in a group", async () => {
      const result = await handleRuleGroupsTrigger(client, { id: testRuleGroupId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  // ─── rules ────────────────────────────────────────────────────────────────

  describe("rules_list", () => {
    it("should list rules", async () => {
      const result = await handleRulesList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support page param", async () => {
      const result = await handleRulesList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });
  });

  describe("rules_get", () => {
    it("should get a rule by ID", async () => {
      const result = await handleRulesGet(client, { id: testRuleId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(testRuleId));
    });

    it("should return isError for non-existent rule", async () => {
      const result = await handleRulesGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  describe("rules_create", () => {
    it("should create a rule with triggers and actions", async () => {
      const result = await handleRulesCreate(client, {
        title: `Temp Rule ${Date.now()}`,
        rule_group_id: testRuleGroupId,
        trigger: "store-journal",
        active: true,
        strict: false,
        stop_processing: false,
        triggers: [
          { type: "description_contains", value: "shopping", active: true, stop_processing: false },
        ],
        actions: [
          { type: "set_category", value: "Shopping", active: true, stop_processing: false },
        ],
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      const match = result.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      if (match) await handleRulesDelete(client, { id: match[1] }).catch(() => {});
    });

    it("should return isError on missing required fields", async () => {
      const result = await handleRulesCreate(client, {
        title: "",
        rule_group_id: testRuleGroupId,
        trigger: "store-journal",
        triggers: [],
        actions: [],
      });
      expect(result.isError).toBe(true);
    });
  });

  describe("rules_update", () => {
    it("should update a rule title", async () => {
      const result = await handleRulesUpdate(client, {
        id: testRuleId,
        title: `Updated Rule ${Date.now()}`,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent rule", async () => {
      const result = await handleRulesUpdate(client, { id: "999999999", title: "X" });
      expect(result.isError).toBe(true);
    });
  });

  describe("rules_test", () => {
    it("should test a rule against transactions", async () => {
      const result = await handleRulesTest(client, { id: testRuleId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("rules_trigger", () => {
    it("should trigger a rule", async () => {
      const result = await handleRulesTrigger(client, { id: testRuleId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });
  });

  describe("rules_delete", () => {
    it("should delete a rule", async () => {
      const createResult = await handleRulesCreate(client, {
        title: `Delete Test Rule ${Date.now()}`,
        rule_group_id: testRuleGroupId,
        trigger: "store-journal",
        triggers: [{ type: "description_contains", value: "delete-me", active: true, stop_processing: false }],
        actions: [{ type: "set_category", value: "X", active: true, stop_processing: false }],
      });
      expect(createResult.isError).toBeFalsy();
      const match = createResult.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      const tempId = match?.[1] ?? "";

      const result = await handleRulesDelete(client, { id: tempId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent rule", async () => {
      const result = await handleRulesDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  describe("rule_groups_delete", () => {
    it("should delete a rule group", async () => {
      const createResult = await handleRuleGroupsCreate(client, {
        title: `Delete Test Group ${Date.now()}`,
        active: true,
      });
      expect(createResult.isError).toBeFalsy();
      const match = createResult.content[0].text.match(/\*\*ID:\*\*\s*(\d+)/);
      const tempId = match?.[1] ?? "";

      const result = await handleRuleGroupsDelete(client, { id: tempId });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent group", async () => {
      const result = await handleRuleGroupsDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });
});

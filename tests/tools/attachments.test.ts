import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { FireflyClient } from "../../src/client/firefly-client.js";
import {
  handleAttachmentsList,
  handleAttachmentsGet,
  handleAttachmentsCreate,
  handleAttachmentsUpdate,
  handleAttachmentsDelete,
  handleAttachmentsUpload,
  handleAttachmentsDownload,
} from "../../src/tools/attachments.js";
import { createTestTransaction, createTestAttachment, cleanup } from "../helpers.js";

describe("attachments tools", () => {
  let client: FireflyClient;
  let journalId: string;
  const createdTransactionIds: number[] = [];
  const createdAttachmentIds: number[] = [];

  beforeAll(async () => {
    client = new FireflyClient(
      process.env.FIREFLY_BASE_URL!,
      process.env.FIREFLY_API_TOKEN!
    );

    // Create a transaction to use as attachable — we need the journal ID
    const tx = await client.post<{
      data: {
        id: string;
        attributes: { transactions: Array<{ transaction_journal_id: string }> };
      };
    }>("/transactions", {
      transactions: [
        {
          type: "withdrawal",
          date: new Date().toISOString().split("T")[0],
          amount: "5.00",
          description: `Attachment Test Transaction ${Date.now()}`,
          source_name: "Test Source",
          destination_name: "Test Destination",
        },
      ],
    });
    createdTransactionIds.push(Number(tx.data.id));
    journalId = tx.data.attributes.transactions[0].transaction_journal_id;
  });

  afterAll(async () => {
    await cleanup(client, {
      attachments: createdAttachmentIds,
      transactions: createdTransactionIds,
    });
  });

  // ─── attachments_list ──────────────────────────────────────────────────────

  describe("attachments_list", () => {
    it("should list attachments", async () => {
      const result = await handleAttachmentsList(client, {});
      expect(result.isError).toBeFalsy();
      expect(result.content[0]).toHaveProperty("type", "text");
    });

    it("should support page param", async () => {
      const result = await handleAttachmentsList(client, { page: 1 });
      expect(result.isError).toBeFalsy();
    });

    it("should return isError when client fails", async () => {
      const badClient = new FireflyClient("http://localhost:19999", "x", { timeout: 2000 });
      const result = await handleAttachmentsList(badClient, {});
      expect(result.isError).toBe(true);
    });
  });

  // ─── attachments_create ────────────────────────────────────────────────────

  describe("attachments_create", () => {
    it("should create attachment metadata", async () => {
      const result = await handleAttachmentsCreate(client, {
        filename: `test-${Date.now()}.txt`,
        attachable_type: "TransactionJournal",
        attachable_id: journalId,
        title: "Test Attachment",
        notes: "Created by test",
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/created|ID/i);

      const match = result.content[0].text.match(/ID[:\s]+(\d+)/i);
      if (match) createdAttachmentIds.push(Number(match[1]));
    });

    it("should return isError for non-existent attachable_id", async () => {
      const result = await handleAttachmentsCreate(client, {
        filename: "test.txt",
        attachable_type: "TransactionJournal",
        attachable_id: "999999999",
      });
      expect(result.isError).toBe(true);
    });
  });

  // ─── attachments_get ───────────────────────────────────────────────────────

  describe("attachments_get", () => {
    it("should get an attachment by ID", async () => {
      const att = await createTestAttachment(client, "TransactionJournal", journalId);
      createdAttachmentIds.push(Number(att.id));

      const result = await handleAttachmentsGet(client, { id: att.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(new RegExp(att.id));
    });

    it("should return isError for non-existent attachment", async () => {
      const result = await handleAttachmentsGet(client, { id: "999999999" });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/404|not found/i);
    });
  });

  // ─── attachments_upload + attachments_download ─────────────────────────────

  describe("attachments_upload", () => {
    it("should upload content to an attachment", async () => {
      const att = await createTestAttachment(client, "TransactionJournal", journalId);
      createdAttachmentIds.push(Number(att.id));

      const content = Buffer.from("Hello, Firefly III!").toString("base64");
      const result = await handleAttachmentsUpload(client, {
        id: att.id,
        content,
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/uploaded/i);
    });

    it("should return isError for non-existent attachment", async () => {
      const result = await handleAttachmentsUpload(client, {
        id: "999999999",
        content: Buffer.from("test").toString("base64"),
      });
      expect(result.isError).toBe(true);
    });
  });

  describe("attachments_download", () => {
    it("should download uploaded content and return base64", async () => {
      // Full cycle: create → upload → download → verify
      const att = await createTestAttachment(client, "TransactionJournal", journalId);
      createdAttachmentIds.push(Number(att.id));

      const originalText = "Hello, Firefly III!";
      const uploadContent = Buffer.from(originalText).toString("base64");
      const uploadResult = await handleAttachmentsUpload(client, {
        id: att.id,
        content: uploadContent,
      });
      expect(uploadResult.isError).toBeFalsy();

      const downloadResult = await handleAttachmentsDownload(client, { id: att.id });
      expect(downloadResult.isError).toBeFalsy();
      expect(downloadResult.content[0].text).toContain("base64");

      // Verify the downloaded content decodes to the original text
      const base64Match = downloadResult.content[0].text.match(/([A-Za-z0-9+/=]+)$/);
      if (base64Match) {
        const decoded = Buffer.from(base64Match[1], "base64").toString("utf8");
        expect(decoded).toBe(originalText);
      }
    });

    it("should return isError for non-existent attachment", async () => {
      const result = await handleAttachmentsDownload(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── attachments_update ────────────────────────────────────────────────────

  describe("attachments_update", () => {
    it("should update attachment title and notes", async () => {
      const att = await createTestAttachment(client, "TransactionJournal", journalId);
      createdAttachmentIds.push(Number(att.id));

      const result = await handleAttachmentsUpdate(client, {
        id: att.id,
        title: `Updated Title ${Date.now()}`,
        notes: "Updated notes",
      });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/updated|ID/i);
    });

    it("should return isError for non-existent attachment", async () => {
      const result = await handleAttachmentsUpdate(client, { id: "999999999", title: "X" });
      expect(result.isError).toBe(true);
    });
  });

  // ─── attachments_delete ────────────────────────────────────────────────────

  describe("attachments_delete", () => {
    it("should delete an attachment", async () => {
      const att = await createTestAttachment(client, "TransactionJournal", journalId);

      const result = await handleAttachmentsDelete(client, { id: att.id });
      expect(result.isError).toBeFalsy();
      expect(result.content[0].text).toMatch(/deleted/i);
    });

    it("should return isError for non-existent attachment", async () => {
      const result = await handleAttachmentsDelete(client, { id: "999999999" });
      expect(result.isError).toBe(true);
    });
  });
});

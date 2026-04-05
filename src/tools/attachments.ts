import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FireflyClient } from "../client/firefly-client.js";
import { errorResult } from "./formatters.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const AttachmentsListSchema = z.object({
  page: z.number().int().positive().optional().describe("Page number (default: 1)"),
});

export const AttachmentsGetSchema = z.object({
  id: z.string().describe("Attachment ID"),
});

export const AttachmentsCreateSchema = z.object({
  filename: z.string().describe("Filename for the attachment"),
  attachable_type: z
    .enum(["Account", "Bill", "Budget", "Category", "PiggyBank", "Tag", "Transaction", "TransactionJournal", "Recurrence"])
    .describe("Type of the attachable resource"),
  attachable_id: z.string().describe("ID of the attachable resource"),
  title: z.string().optional().describe("Optional display title"),
  notes: z.string().optional().describe("Optional notes"),
});

export const AttachmentsUpdateSchema = z.object({
  id: z.string().describe("Attachment ID"),
  filename: z.string().optional().describe("New filename"),
  title: z.string().optional().describe("New title"),
  notes: z.string().optional().describe("New notes"),
});

export const AttachmentsDeleteSchema = z.object({
  id: z.string().describe("Attachment ID"),
});

export const AttachmentsUploadSchema = z.object({
  id: z.string().describe("Attachment ID"),
  content: z.string().describe("Base64-encoded file content"),
});

export const AttachmentsDownloadSchema = z.object({
  id: z.string().describe("Attachment ID"),
});

export type AttachmentsListParams = z.infer<typeof AttachmentsListSchema>;
export type AttachmentsGetParams = z.infer<typeof AttachmentsGetSchema>;
export type AttachmentsCreateParams = z.infer<typeof AttachmentsCreateSchema>;
export type AttachmentsUpdateParams = z.infer<typeof AttachmentsUpdateSchema>;
export type AttachmentsDeleteParams = z.infer<typeof AttachmentsDeleteSchema>;
export type AttachmentsUploadParams = z.infer<typeof AttachmentsUploadSchema>;
export type AttachmentsDownloadParams = z.infer<typeof AttachmentsDownloadSchema>;

// ─── Internal types ───────────────────────────────────────────────────────────

interface AttachmentAttributes {
  filename?: string;
  title?: string;
  notes?: string;
  attachable_type?: string;
  attachable_id?: number;
  mime?: string;
  size?: number;
  uploaded?: boolean;
}

interface AttachmentItem {
  id: string;
  attributes: AttachmentAttributes;
}

interface AttachmentResponse {
  data: AttachmentItem;
}

interface AttachmentsListResponse {
  data: AttachmentItem[];
  meta?: {
    pagination?: {
      total: number;
      current_page: number;
      total_pages: number;
    };
  };
}

// ─── Formatters ───────────────────────────────────────────────────────────────

function formatAttachment(item: AttachmentItem): string {
  const a = item.attributes;
  const parts = [`**Attachment ID:** ${item.id}`, `**Filename:** ${a.filename ?? "(none)"}`];
  if (a.title) parts.push(`**Title:** ${a.title}`);
  if (a.attachable_type) parts.push(`**Attachable:** ${a.attachable_type} #${a.attachable_id ?? "?"}`);
  if (a.mime) parts.push(`**MIME:** ${a.mime}`);
  if (a.size !== undefined) parts.push(`**Size:** ${a.size} bytes`);
  if (a.uploaded !== undefined) parts.push(`**Uploaded:** ${a.uploaded ? "yes" : "no"}`);
  if (a.notes) parts.push(`**Notes:** ${a.notes}`);
  return parts.join("\n");
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

export async function handleAttachmentsList(
  client: FireflyClient,
  params: AttachmentsListParams
): Promise<CallToolResult> {
  try {
    const q: Record<string, string> = {};
    if (params.page !== undefined) q.page = String(params.page);

    const data = await client.get<AttachmentsListResponse>("/attachments", q);
    const items = data.data;

    if (items.length === 0) {
      return { content: [{ type: "text", text: "No attachments found." }] };
    }

    const lines = items.map((item) => formatAttachment(item));
    const pagination = data.meta?.pagination;
    if (pagination) {
      lines.push(`\n*Page ${pagination.current_page} of ${pagination.total_pages} (${pagination.total} total)*`);
    }

    return { content: [{ type: "text", text: lines.join("\n\n---\n\n") }] };
  } catch (error) {
    return errorResult("listing attachments", error);
  }
}

export async function handleAttachmentsGet(
  client: FireflyClient,
  params: AttachmentsGetParams
): Promise<CallToolResult> {
  try {
    const data = await client.get<AttachmentResponse>(`/attachments/${params.id}`);
    return { content: [{ type: "text", text: formatAttachment(data.data) }] };
  } catch (error) {
    return errorResult("getting attachment", error);
  }
}

export async function handleAttachmentsCreate(
  client: FireflyClient,
  params: AttachmentsCreateParams
): Promise<CallToolResult> {
  try {
    const body: Record<string, unknown> = {
      filename: params.filename,
      attachable_type: params.attachable_type,
      attachable_id: params.attachable_id,
    };
    if (params.title !== undefined) body.title = params.title;
    if (params.notes !== undefined) body.notes = params.notes;

    const data = await client.post<AttachmentResponse>("/attachments", body);
    return {
      content: [
        {
          type: "text",
          text: `Attachment created successfully. ID: ${data.data.id}\n\n${formatAttachment(data.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult("creating attachment", error);
  }
}

export async function handleAttachmentsUpdate(
  client: FireflyClient,
  params: AttachmentsUpdateParams
): Promise<CallToolResult> {
  try {
    const body: Record<string, unknown> = {};
    if (params.filename !== undefined) body.filename = params.filename;
    if (params.title !== undefined) body.title = params.title;
    if (params.notes !== undefined) body.notes = params.notes;

    const data = await client.put<AttachmentResponse>(`/attachments/${params.id}`, body);
    return {
      content: [
        {
          type: "text",
          text: `Attachment updated successfully. ID: ${data.data.id}\n\n${formatAttachment(data.data)}`,
        },
      ],
    };
  } catch (error) {
    return errorResult("updating attachment", error);
  }
}

export async function handleAttachmentsDelete(
  client: FireflyClient,
  params: AttachmentsDeleteParams
): Promise<CallToolResult> {
  try {
    await client.delete(`/attachments/${params.id}`);
    return { content: [{ type: "text", text: `Attachment ${params.id} deleted successfully.` }] };
  } catch (error) {
    return errorResult("deleting attachment", error);
  }
}

export async function handleAttachmentsUpload(
  client: FireflyClient,
  params: AttachmentsUploadParams
): Promise<CallToolResult> {
  try {
    const binary = Buffer.from(params.content, "base64");
    await client.postRaw(`/attachments/${params.id}/upload`, binary, "application/octet-stream");
    return {
      content: [{ type: "text", text: `File uploaded successfully to attachment ${params.id}.` }],
    };
  } catch (error) {
    return errorResult("uploading attachment", error);
  }
}

export async function handleAttachmentsDownload(
  client: FireflyClient,
  params: AttachmentsDownloadParams
): Promise<CallToolResult> {
  try {
    const buffer = await client.getRaw(`/attachments/${params.id}/download`);
    const base64 = buffer.toString("base64");
    return {
      content: [
        {
          type: "text",
          text: `Attachment ${params.id} downloaded successfully (base64):\n${base64}`,
        },
      ],
    };
  } catch (error) {
    return errorResult("downloading attachment", error);
  }
}

// ─── Annotations ──────────────────────────────────────────────────────────────

const readOnlyAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

const writeAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

const deleteAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};

export const attachmentsListAnnotations = { title: "Attachments: List", ...readOnlyAnnotations };
export const attachmentsGetAnnotations = { title: "Attachments: Get", ...readOnlyAnnotations };
export const attachmentsCreateAnnotations = { title: "Attachments: Create Metadata", ...writeAnnotations };
export const attachmentsUpdateAnnotations = { title: "Attachments: Update", ...writeAnnotations };
export const attachmentsDeleteAnnotations = { title: "Attachments: Delete", ...deleteAnnotations };
export const attachmentsUploadAnnotations = { title: "Attachments: Upload File", ...writeAnnotations };
export const attachmentsDownloadAnnotations = { title: "Attachments: Download File", ...readOnlyAnnotations };

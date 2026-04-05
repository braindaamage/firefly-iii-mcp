import { z } from "zod";
import { config as loadDotenv } from "dotenv";

loadDotenv();

const configSchema = z.object({
  FIREFLY_BASE_URL: z.string().url("FIREFLY_BASE_URL must be a valid URL"),
  FIREFLY_API_TOKEN: z.string().min(1, "FIREFLY_API_TOKEN is required"),
  MCP_AUTH_TOKEN: z.string().optional(),
  TRANSPORT: z.enum(["http", "stdio"]).default("http"),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default("0.0.0.0"),
  FIREFLY_API_TIMEOUT: z.coerce.number().int().positive().default(30000),
  MAX_PAGE_FETCH: z.coerce.number().int().positive().default(10),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

function loadConfig() {
  const result = configSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Configuration error:\n${issues}`);
  }
  return result.data;
}

export const appConfig = loadConfig();

export type AppConfig = typeof appConfig;

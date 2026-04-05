// Load .env.test manually as a fallback (envFiles in vitest config may not work in all environments)
import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../.env.test") });

const required = ["FIREFLY_BASE_URL", "FIREFLY_API_TOKEN"];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(
      `Missing required env var: ${key}. Please configure .env.test (see .env.example).`
    );
  }
}

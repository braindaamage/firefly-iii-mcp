import { config } from "dotenv";
import { resolve } from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load .env.test before all tests
config({ path: resolve(__dirname, "../.env.test") });

// Validate required env vars are present
const required = ["FIREFLY_BASE_URL", "FIREFLY_API_TOKEN"];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(
      `Missing required env var: ${key}. Please configure .env.test (see .env.example).`
    );
  }
}

// Vitest loads .env.test automatically via envFiles in vitest.config.ts.
// This setup file only validates that required env vars are present.

const required = ["FIREFLY_BASE_URL", "FIREFLY_API_TOKEN"];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(
      `Missing required env var: ${key}. Please configure .env.test (see .env.example).`
    );
  }
}

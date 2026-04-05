import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { FireflyClient } from "./client/firefly-client.js";
import { accountsListTool, handleAccountsList, AccountsListSchema } from "./tools/accounts.js";
import type { AppConfig } from "./config.js";

export function createMcpServer(config: AppConfig): McpServer {
  const client = new FireflyClient(config.FIREFLY_BASE_URL, config.FIREFLY_API_TOKEN, {
    timeout: config.FIREFLY_API_TIMEOUT,
    maxPageFetch: config.MAX_PAGE_FETCH,
  });

  const server = new McpServer({
    name: "firefly-iii-mcp",
    version: "0.1.0",
  });

  // Register accounts_list tool
  server.tool(
    accountsListTool.name,
    accountsListTool.description,
    AccountsListSchema.shape,
    async (params) => {
      return handleAccountsList(client, params);
    }
  );

  return server;
}

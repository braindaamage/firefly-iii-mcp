import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { appConfig } from "./config.js";
import { createMcpServer } from "./server.js";
import { createAuthMiddleware } from "./auth.js";

async function main() {
  const server = createMcpServer(appConfig);

  if (appConfig.TRANSPORT === "stdio") {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("[firefly-iii-mcp] Running in stdio mode");
    return;
  }

  // HTTP mode (Streamable HTTP)
  const app = express();
  app.use(express.json());
  app.use(createAuthMiddleware(appConfig.MCP_AUTH_TOKEN));

  app.post("/mcp", async (req, res) => {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
    res.on("finish", () => {
      transport.close();
    });
  });

  app.get("/mcp", async (req, res) => {
    res.status(405).json({
      error: "Method Not Allowed",
      message: "Use POST /mcp for MCP requests",
    });
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", version: "0.1.0" });
  });

  const { PORT, HOST } = appConfig;
  app.listen(PORT, HOST, () => {
    console.error(`[firefly-iii-mcp] HTTP server listening on ${HOST}:${PORT}`);
    console.error(`[firefly-iii-mcp] MCP endpoint: POST http://${HOST}:${PORT}/mcp`);
  });
}

main().catch((err) => {
  console.error("[firefly-iii-mcp] Fatal error:", err);
  process.exit(1);
});

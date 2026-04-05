import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { type Express } from "express";
import { appConfig, type AppConfig } from "./config.js";
import { createMcpServer } from "./server.js";
import { createAuthMiddleware } from "./auth.js";
import { logger, initLogger } from "./logger.js";

export function createHttpApp(config: AppConfig): Express {
  const server = createMcpServer(config);
  const app = express();

  // 1. JSON parsing
  app.use(express.json());

  // 2. Request logging
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      const duration = Date.now() - start;
      logger.info(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
    });
    next();
  });

  // 3. Health check (NO auth required)
  app.get("/health", (_req, res) => {
    res.json({ status: "ok", version: "1.0.0" });
  });

  // 4. Auth middleware (applies only to routes registered AFTER this line)
  app.use(createAuthMiddleware(config.MCP_AUTH_TOKEN));

  // 5. MCP routes (auth required)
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

  return app;
}

async function main() {
  initLogger(appConfig.LOG_LEVEL);

  if (appConfig.TRANSPORT === "stdio") {
    const server = createMcpServer(appConfig);
    const transport = new StdioServerTransport();
    await server.connect(transport);
    logger.info("[firefly-iii-mcp] Running in stdio mode");
    return;
  }

  // HTTP mode (Streamable HTTP)
  logger.debug(
    `Configuration: transport=${appConfig.TRANSPORT}, logLevel=${appConfig.LOG_LEVEL}, timeout=${appConfig.FIREFLY_API_TIMEOUT}ms`
  );

  const app = createHttpApp(appConfig);

  const { PORT, HOST } = appConfig;
  app.listen(PORT, HOST, () => {
    logger.info(`[firefly-iii-mcp] HTTP server listening on ${HOST}:${PORT}`);
    logger.info(`[firefly-iii-mcp] MCP endpoint: POST http://${HOST}:${PORT}/mcp`);
  });
}

const isMainModule = import.meta.url === new URL(process.argv[1], "file://").href;
if (isMainModule) {
  main().catch((err) => {
    logger.error(`[firefly-iii-mcp] Fatal error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}

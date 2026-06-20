/**
 * ZombieCoder Agent Workstation — Server Entry Point
 *
 * Port: 15600
 * Organized: server/ folder
 * Principle: Server calls providers via interface, does NOT embed them
 * Logging: every request logged (who, when, how, what, duration, IP)
 * Dashboard: /dashboard — browser-based test UI
 */

import * as http from "http";
import * as fs from "fs";
import * as path from "path";

// ============================================================
// Load .env
// ============================================================
// Load .env from project root (2 levels up from dist/server/)
const envPath = path.join(__dirname, "..", "..", ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      process.env[trimmed.substring(0, eq).trim()] = trimmed.substring(eq + 1).trim();
    }
  }
}

// ============================================================
// Logger
// ============================================================
import { logger } from "./logger";

// ============================================================
// Providers (called via interface, NOT embedded)
// ============================================================
import { OpenCodeProvider } from "../src/providers/opencode-provider";
import { OllamaProvider } from "../src/providers/ollama-provider";
import { GoogleProvider } from "../src/providers/google-provider";
import { ProviderRegistry } from "../src/providers/provider-registry";

// ============================================================
// Tools
// ============================================================
import { ToolRegistry } from "../src/tools/tool-registry";
import { ListDirectoryTool, ReadFileTool, WriteFileTool, SearchInFileTool } from "../src/tools/filesystem";
import { RequestsGetTool, RequestsPostTool } from "../src/tools/http";
import { WebBaseLoader, HtmlToTextTool } from "../src/tools/web";
import { DuckDuckGoSearchTool } from "../src/tools/search";
import { SQLiteAdapter, PostgreSQLAdapter, MySQLAdapter, QuerySqlTool, InfoSqlTool, ListTablesSqlTool, SampleSqlTool } from "../src/tools/sql";

// ============================================================
// Agent & Supervisor
// ============================================================
import { AgentExecutor } from "../src/agent";
import { SupervisorAgent } from "../src/supervisor";

// ============================================================
// Routes
// ============================================================
import { createApiRouter } from "./routes/api";

// ============================================================
// Config
// ============================================================
const PORT = parseInt(process.env.PORT || "15600", 10);
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_DIR = path.join(__dirname, "public");

// ============================================================
// Initialize Providers (SERVER CALLS VIA INTERFACE, DOES NOT EMBED)
// ============================================================
const providerRegistry = new ProviderRegistry();

const opencodeProvider = new OpenCodeProvider({
  name: "opencode",
  apiBase: process.env.OPENCODE_API_BASE || "https://opencode.ai/zen/v1",
  apiKey: process.env.OPENCODE_API_KEY || "",
  defaultModel: "mimo-v2.5-free",
});

const ollamaProvider = new OllamaProvider({
  name: "ollama",
  apiBase: process.env.OLLAMA_BASE_URL || "http://127.0.0.1:5010",
  apiKey: process.env.OLLAMA_API_KEY || "local-bypass",
  defaultModel: process.env.OLLAMA_MODEL || "qwen2.5-coder:3b",
});

// Google Provider (Gemini)
const googleProvider = new GoogleProvider({
  name: "google",
  apiBase: process.env.GOOGLE_API_BASE || "https://generativelanguage.googleapis.com/v1beta",
  apiKey: process.env.GOOGLE_API_KEY || "",
  defaultModel: process.env.GOOGLE_MODEL || "gemini-2.0-flash",
});

// Register providers
providerRegistry.register(opencodeProvider, 10);
providerRegistry.register(ollamaProvider, 5);
providerRegistry.register(googleProvider, 8);

// ============================================================
// Initialize Tools
// ============================================================
const toolRegistry = new ToolRegistry();

// Filesystem Tools
toolRegistry.register(new ListDirectoryTool());
toolRegistry.register(new ReadFileTool());
toolRegistry.register(new WriteFileTool());
toolRegistry.register(new SearchInFileTool());

// HTTP Tools
toolRegistry.register(new RequestsGetTool());
toolRegistry.register(new RequestsPostTool());

// Web Tools
toolRegistry.register(new WebBaseLoader());
toolRegistry.register(new HtmlToTextTool());

// Search Tools
toolRegistry.register(new DuckDuckGoSearchTool());

// SQL Tools - Database Configuration
const DB_TYPE = process.env.DB_TYPE || "sqlite";

if (DB_TYPE === "sqlite") {
  const dbPath = process.env.SQLITE_DB_PATH || "./data/database.db";
  const sqliteAdapter = new SQLiteAdapter(dbPath);
  toolRegistry.register(new QuerySqlTool(sqliteAdapter));
  toolRegistry.register(new InfoSqlTool(sqliteAdapter));
  toolRegistry.register(new ListTablesSqlTool(sqliteAdapter));
  toolRegistry.register(new SampleSqlTool(sqliteAdapter));
} else if (DB_TYPE === "mysql") {
  const mysqlAdapter = new MySQLAdapter({
    host: process.env.MYSQL_HOST || "localhost",
    port: parseInt(process.env.MYSQL_PORT || "3306", 10),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "105585",
    database: process.env.MYSQL_DATABASE || "zombiecoder",
  });
  toolRegistry.register(new QuerySqlTool(mysqlAdapter));
  toolRegistry.register(new InfoSqlTool(mysqlAdapter));
  toolRegistry.register(new ListTablesSqlTool(mysqlAdapter));
  toolRegistry.register(new SampleSqlTool(mysqlAdapter));
} else if (DB_TYPE === "postgresql") {
  const pgAdapter = new PostgreSQLAdapter({
    host: process.env.POSTGRES_HOST || "localhost",
    port: parseInt(process.env.POSTGRES_PORT || "5432", 10),
    user: process.env.POSTGRES_USER || "postgres",
    password: process.env.POSTGRES_PASSWORD || "105585",
    database: process.env.POSTGRES_DATABASE || "zm",
  });
  toolRegistry.register(new QuerySqlTool(pgAdapter));
  toolRegistry.register(new InfoSqlTool(pgAdapter));
  toolRegistry.register(new ListTablesSqlTool(pgAdapter));
  toolRegistry.register(new SampleSqlTool(pgAdapter));
}

// ============================================================
// Initialize Agents
// ============================================================
const agents = {
  architect: new AgentExecutor({
    name: "SolutionArchitectAgent",
    systemPrompt: `You are a senior technical architect.
Analyze requirements and provide structured architectural solutions.
Use tools when you need to read files or search for information.`,
    tools: toolRegistry,
    maxIterations: 5,
  }),
  developer: new AgentExecutor({
    name: "DevelopmentEngineerAgent",
    systemPrompt: `You are a senior software engineer.
Help with feature development, bug fixing, code review, and refactoring.
Use tools to read/write files when needed.`,
    tools: toolRegistry,
    maxIterations: 5,
  }),
  qa: new AgentExecutor({
    name: "QualityAssuranceAgent",
    systemPrompt: `You are a QA specialist.
Help with test planning, test case generation, and defect analysis.
Be thorough and evidence-based.`,
    tools: toolRegistry,
    maxIterations: 5,
  }),
  docs: new AgentExecutor({
    name: "DocumentationAgent",
    systemPrompt: `You are a technical documentation specialist.
Help with API docs, user guides, and architecture docs.
Use tools to read files for documentation.`,
    tools: toolRegistry,
    maxIterations: 3,
  }),
  ops: new AgentExecutor({
    name: "OperationsAgent",
    systemPrompt: `You are a DevOps specialist.
Help with deployment planning, monitoring, and incident response.
Use tools to check system status.`,
    tools: toolRegistry,
    maxIterations: 3,
  }),
};

// ============================================================
// Supervisor
// ============================================================
const supervisor = new SupervisorAgent();
for (const name of Object.keys(agents)) {
  supervisor.registerAgent({
    name,
    systemPrompt: "",
    description: `${name} agent`,
    tools: toolRegistry,
    maxIterations: 3,
  });
}

// ============================================================
// API Router
// ============================================================
const apiRouter = createApiRouter({
  providerRegistry,
  toolRegistry,
  agents,
  supervisor,
  opencodeProvider,
  ollamaProvider,
  googleProvider,
});

// ============================================================
// MIME types for static files
// ============================================================
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
};

// ============================================================
// Request Handler
// ============================================================
async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);
  const pathname = url.pathname;

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(200);
    res.end();
    return;
  }

  const startTime = Date.now();
  const clientIp = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown") as string;
  const requestId = logger.newRequestId();

  try {
    // ============ HEALTH ============
    if (pathname === "/health" || pathname === "/") {
      const response = {
        status: "ok",
        name: "ZombieCoder Agent Workstation",
        version: "2.0.0",
        uptime: process.uptime(),
        providers: providerRegistry.list(),
        tools: toolRegistry.list().map((t) => t.name),
        agents: Object.keys(agents),
        pages: { login: "/login", register: "/register", admin: "/admin" },
        dashboard: "/dashboard",
        logs: "/api/logs",
        requestId,
      };
      json(res, 200, response);
      logger.success(requestId, req.method || "GET", pathname, 200, Date.now() - startTime, clientIp);
      return;
    }

    // ============ PAGE ROUTES ============
    if (pathname === "/login") {
      await serveFile(res, path.join(PUBLIC_DIR, "login.html"));
      logger.success(requestId, req.method || "GET", pathname, 200, Date.now() - startTime, clientIp);
      return;
    }
    if (pathname === "/register") {
      await serveFile(res, path.join(PUBLIC_DIR, "register.html"));
      logger.success(requestId, req.method || "GET", pathname, 200, Date.now() - startTime, clientIp);
      return;
    }
    if (pathname === "/admin") {
      await serveFile(res, path.join(PUBLIC_DIR, "admin.html"));
      logger.success(requestId, req.method || "GET", pathname, 200, Date.now() - startTime, clientIp);
      return;
    }

    // ============ API ROUTES ============
    if (pathname.startsWith("/api/")) {
      await apiRouter(req, res);
      const duration = Date.now() - startTime;
      if (res.statusCode && res.statusCode >= 400) {
        logger.failure(requestId, req.method || "GET", pathname, res.statusCode, duration, clientIp);
      } else {
        logger.success(requestId, req.method || "GET", pathname, res.statusCode || 200, duration, clientIp);
      }
      return;
    }

    // ============ DASHBOARD ============
    if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
      await serveStatic(req, res, PUBLIC_DIR);
      logger.success(requestId, req.method || "GET", pathname, res.statusCode || 200, Date.now() - startTime, clientIp);
      return;
    }

    // ============ STATIC FILES ============
    await serveStatic(req, res, PUBLIC_DIR);
    logger.success(requestId, req.method || "GET", pathname, res.statusCode || 200, Date.now() - startTime, clientIp);
  } catch (err) {
    const duration = Date.now() - startTime;
    const errMsg = err instanceof Error ? err.message : String(err);
    const errStack = err instanceof Error ? err.stack : undefined;
    logger.appError(requestId, req.method || "GET", pathname, clientIp, errMsg, errStack);
    json(res, 500, { error: errMsg, requestId });
  }
}

// ============================================================
// Static File Server
// ============================================================
async function serveStatic(req: http.IncomingMessage, res: http.ServerResponse, baseDir: string) {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);
  let filePath = path.join(
    baseDir,
    url.pathname === "/dashboard"
      ? "index.html"
      : url.pathname === "/"
        ? "index.html"
        : url.pathname
  );

  // Security: prevent directory traversal
  if (!filePath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const stat = await fs.promises.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, "index.html");
      await fs.promises.stat(filePath);
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || "application/octet-stream";
    const content = await fs.promises.readFile(filePath);
    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end("Not Found");
  }
}

/**
 * Serve a single file directly (for page routes)
 */
async function serveFile(res: http.ServerResponse, filePath: string) {
  try {
    const content = await fs.promises.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end("Page not found");
  }
}

// ============================================================
// Helpers
// ============================================================
function json(res: http.ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data, null, 2));
}

// ============================================================
// Start Server
// ============================================================
const server = http.createServer(handleRequest);
server.listen(PORT, HOST, () => {
  const banner = `
╔══════════════════════════════════════════════════════════════╗
║              ZombieCoder Agent Workstation v2.0              ║
╠══════════════════════════════════════════════════════════════╣
║  Server:      http://${HOST}:${PORT}                              ║
║  Dashboard:   http://localhost:${PORT}/dashboard                  ║
║  Health:      http://localhost:${PORT}/health                     ║
║  API Test:    http://localhost:${PORT}/api/test                   ║
║  Logs:        http://localhost:${PORT}/api/logs                   ║
║                                                                    ║
║  Endpoints:                                                        ║
║    GET  /api/providers       - List providers                      ║
║    POST /api/providers/test  - Test a provider                     ║
║    GET  /api/tools           - List tools                          ║
║    POST /api/tools/execute   - Execute a tool                      ║
║    GET  /api/agents          - List agents                         ║
║    POST /api/chat            - Chat with an agent                  ║
║    POST /api/supervisor      - Delegate to supervisor              ║
║    POST /api/parsers         - Test parsers                        ║
║    POST /api/memory          - Test memory                         ║
║    GET  /api/logs            - View logs                           ║
║    GET  /api/test            - Run system tests                    ║
║                                                                    ║
║  Providers: ${providerRegistry.list().join(", ")}                    ║
║  Tools: ${toolRegistry.list().length} registered                                  ║
║  Agents: ${Object.keys(agents).join(", ")}                                         ║
╚══════════════════════════════════════════════════════════════════╝
  `;
  console.log(banner);

  // Log startup
  logger.runtime(`Server started on port ${PORT}`, {
    host: HOST,
    port: PORT,
    providers: providerRegistry.list(),
    tools: toolRegistry.list().length,
    agents: Object.keys(agents),
  });
});

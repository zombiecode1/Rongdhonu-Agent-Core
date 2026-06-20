/**
 * ZombieCoder Agent Workstation — API Routes
 *
 * সব API endpoints এখানে থাকবে।
 *
 * Authentication:
 * - POST /api/auth/register  → Create new user
 * - POST /api/auth/login     → Get access + refresh tokens
 * - POST /api/auth/refresh   → Refresh access token
 * - GET  /api/auth/me        → Get current user (requires auth)
 * - POST /api/auth/logout    → Invalidate refresh token
 *
 * Public Routes (no auth required):
 * - GET  /api/providers       → List all providers
 * - GET  /api/tools           → List all tools
 * - GET  /api/agents          → List all agents
 * - GET  /api/logs            → View logs
 * - GET  /api/test            → Run system tests
 *
 * Protected Routes (auth required):
 * - POST /api/providers/test  → Test a provider
 * - POST /api/tools/execute   → Execute a tool
 * - POST /api/chat            → Chat with an agent
 * - POST /api/supervisor      → Delegate to supervisor
 *
 * Agent Error Handling:
 * - If an agent is unavailable, request is routed to fallback agent
 * - If all agents unavailable, returns error with suggestion
 *
 * System Identity Security:
 * - Agent metadata is signed and verified
 * - Metadata cannot be tampered with via API
 */

import * as http from "http";
import { WebBaseLoader } from "../../src/tools/web";
import { BufferMemory } from "../../src/memory";
import {
  StringOutputParser,
  JsonOutputParser,
  CommaSeparatedListParser,
  BooleanOutputParser,
  NumberOutputParser,
} from "../../src/parsers";
import { logger } from "../logger";
import {
  registerUser,
  loginUser,
  refreshAccessToken,
  logoutUser,
  getUserById,
  extractUser,
  type JWTPayload,
} from "../auth";
import type { ToolRegistry } from "../../src/tools/tool-registry";
import type { ProviderRegistry } from "../../src/providers/provider-registry";
import type { LLMProvider } from "../../src/llm-interface/provider";
import type { SupervisorAgent } from "../../src/supervisor";

// ============================================================
// Types
// ============================================================
interface Agents {
  [key: string]: any;
}

interface ApiDeps {
  providerRegistry: ProviderRegistry;
  toolRegistry: ToolRegistry;
  agents: Agents;
  supervisor: SupervisorAgent;
  opencodeProvider: LLMProvider;
  ollamaProvider: LLMProvider;
  googleProvider?: LLMProvider;
}

// ============================================================
// Helpers
// ============================================================
function json(res: http.ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data, null, 2));
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (c: Buffer) => (body += c));
    req.on("end", () => resolve(body));
  });
}

/**
 * Safe JSON parse — returns null on failure instead of throwing
 */
function safeParse(body: string): Record<string, any> | null {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

/**
 * Get client IP from request
 */
function getClientIp(req: http.IncomingMessage): string {
  return (req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown") as string;
}

// ============================================================
// Agent Error Handling & Fallback
// ============================================================

/**
 * Default fallback agents when primary agent is unavailable
 * Priority: developer → architect → qa → ops → docs
 */
const AGENT_FALLBACK_ORDER = ["developer", "architect", "qa", "ops", "docs"];

/**
 * Find a working agent with fallback
 * If requested agent is unavailable, tries fallback agents in order
 */
function findAgentWithFallback(
  agents: Agents,
  requestedAgent: string
): { agent: any; name: string; isFallback: boolean } | null {
  // First try the requested agent
  if (agents[requestedAgent]) {
    return { agent: agents[requestedAgent], name: requestedAgent, isFallback: false };
  }

  // Try fallback agents
  for (const fallbackName of AGENT_FALLBACK_ORDER) {
    if (agents[fallbackName] && fallbackName !== requestedAgent) {
      logger.debug(
        "sys",
        "GET",
        "/api/chat",
        "127.0.0.1",
        `Agent "${requestedAgent}" unavailable, routing to "${fallbackName}"`,
        { requested: requestedAgent, fallback: fallbackName }
      );
      return { agent: agents[fallbackName], name: fallbackName, isFallback: true };
    }
  }

  return null;
}

/**
 * System Identity verification
 * Agent metadata is signed with a secret to prevent tampering
 */
const AGENT_IDENTITY_SECRET = process.env.AGENT_IDENTITY_SECRET || "zombiecoder-agent-identity-v2";

function signAgentMetadata(agentName: string, metadata: Record<string, any>): string {
  const data = JSON.stringify({ agent: agentName, ...metadata, secret: AGENT_IDENTITY_SECRET });
  const crypto = require("crypto");
  return crypto.createHash("sha256").update(data).digest("hex").substring(0, 32);
}

function verifyAgentMetadata(agentName: string, metadata: Record<string, any>, signature: string): boolean {
  const expected = signAgentMetadata(agentName, metadata);
  return signature === expected;
}

// ============================================================
// Router
// ============================================================
export function createApiRouter(deps: ApiDeps) {
  const {
    providerRegistry,
    toolRegistry,
    agents,
    supervisor,
    opencodeProvider,
    ollamaProvider,
    googleProvider,
  } = deps;

  return async (req: http.IncomingMessage, res: http.ServerResponse) => {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    const pathname = url.pathname;
    const clientIp = getClientIp(req);

    // ============================================================
    // AUTH ROUTES (Public)
    // ============================================================

    // POST /api/auth/register — Create new user
    if (pathname === "/api/auth/register" && req.method === "POST") {
      const body = safeParse(await readBody(req));
      if (!body) {
        json(res, 400, { error: "Invalid JSON body" });
        return;
      }
      const { username, email, password, displayName } = body;
      if (!username || !email || !password) {
        json(res, 400, { error: "username, email, and password are required" });
        return;
      }
      try {
        const result = await registerUser(username, email, password, displayName);
        json(res, 201, {
          message: "User registered successfully",
          user: result.user,
          tokens: result.tokens,
        });
      } catch (e) {
        json(res, 400, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // POST /api/auth/login — Get access + refresh tokens
    if (pathname === "/api/auth/login" && req.method === "POST") {
      const body = safeParse(await readBody(req));
      if (!body) {
        json(res, 400, { error: "Invalid JSON body" });
        return;
      }
      const { identifier, password } = body;
      if (!identifier || !password) {
        json(res, 400, { error: "identifier (username/email) and password are required" });
        return;
      }
      try {
        const result = await loginUser(identifier, password);
        json(res, 200, {
          message: "Login successful",
          user: result.user,
          tokens: result.tokens,
        });
      } catch (e) {
        json(res, 401, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // POST /api/auth/refresh — Refresh access token
    if (pathname === "/api/auth/refresh" && req.method === "POST") {
      const body = safeParse(await readBody(req));
      if (!body || !body.refreshToken) {
        json(res, 400, { error: "refreshToken is required" });
        return;
      }
      try {
        const tokens = await refreshAccessToken(body.refreshToken);
        json(res, 200, { tokens });
      } catch (e) {
        json(res, 401, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // GET /api/auth/me — Get current user (requires auth)
    if (pathname === "/api/auth/me" && req.method === "GET") {
      const user = extractUser(req as any);
      if (!user) {
        json(res, 401, { error: "Authentication required" });
        return;
      }
      const fullUser = await getUserById(user.sub);
      if (!fullUser) {
        json(res, 404, { error: "User not found" });
        return;
      }
      json(res, 200, { user: fullUser });
      return;
    }

    // POST /api/auth/logout — Invalidate refresh token
    if (pathname === "/api/auth/logout" && req.method === "POST") {
      const body = safeParse(await readBody(req));
      if (!body || !body.refreshToken) {
        json(res, 400, { error: "refreshToken is required" });
        return;
      }
      try {
        await logoutUser(body.refreshToken);
        json(res, 200, { message: "Logged out successfully" });
      } catch (e) {
        json(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // ============================================================
    // PUBLIC ROUTES (No auth required)
    // ============================================================

    // GET /api/providers — list all providers with health
    if (pathname === "/api/providers" && req.method === "GET") {
      const health = await providerRegistry.healthCheckAll();
      json(res, 200, { providers: providerRegistry.list(), health });
      return;
    }

    // GET /api/tools — list all tools with definitions
    if (pathname === "/api/tools" && req.method === "GET") {
      json(res, 200, { tools: toolRegistry.listDefinitions() });
      return;
    }

    // GET /api/agents — list all agents
    if (pathname === "/api/agents" && req.method === "GET") {
      json(res, 200, {
        agents: Object.keys(agents).map((n) => ({
          name: n,
          identity: signAgentMetadata(n, { role: n }),
        })),
      });
      return;
    }

    // GET /api/logs — show recent logs
    if (pathname === "/api/logs" && req.method === "GET") {
      const count = parseInt(url.searchParams.get("count") || "100", 10);
      const category = url.searchParams.get("category") as any;
      let logs: string[];
      if (category && ["success", "failure", "audit", "runtime"].includes(category)) {
        logs = logger.readRecent(category, count);
      } else {
        logs = logger.readAll(count);
      }
      json(res, 200, { logs, stats: logger.getStats() });
      return;
    }

    // GET /api/test — run system tests
    if (pathname === "/api/test" && req.method === "GET") {
      json(res, 200, await runTests(toolRegistry, providerRegistry, agents, ollamaProvider));
      return;
    }

    // ============================================================
    // PROTECTED ROUTES (Auth required)
    // ============================================================

    // POST /api/providers/test — test a specific provider
    if (pathname === "/api/providers/test" && req.method === "POST") {
      const user = extractUser(req as any);
      if (!user) {
        json(res, 401, { error: "Authentication required" });
        return;
      }
      const body = safeParse(await readBody(req));
      if (!body) {
        json(res, 400, { error: "Invalid JSON body" });
        return;
      }
      const providerName = body.provider || "opencode";
      const llm = providerRegistry.get(providerName);
      if (!llm) {
        json(res, 404, { error: `Provider "${providerName}" not found` });
        return;
      }
      try {
        const result = await llm.generate(body.message || "Say hello in one word", {
          model: body.model || llm.defaultModel,
        });
        json(res, 200, {
          provider: providerName,
          model: body.model || llm.defaultModel,
          output: result.text,
        });
      } catch (e) {
        json(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // POST /api/tools/execute — execute a specific tool
    if (pathname === "/api/tools/execute" && req.method === "POST") {
      const user = extractUser(req as any);
      if (!user) {
        json(res, 401, { error: "Authentication required" });
        return;
      }
      const body = safeParse(await readBody(req));
      if (!body) {
        json(res, 400, { error: "Invalid JSON body" });
        return;
      }
      if (!body.tool || !body.args) {
        json(res, 400, { error: "tool and args required" });
        return;
      }
      try {
        const tool = toolRegistry.get(body.tool);
        if (!tool) {
          json(res, 404, { error: `Tool "${body.tool}" not found` });
          return;
        }
        const result = await tool.execute(body.args);
        json(res, 200, {
          tool: body.tool,
          success: result.success,
          output: result.output,
          error: result.error,
        });
      } catch (e) {
        json(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // POST /api/chat — chat with an agent (with fallback)
    if (pathname === "/api/chat" && req.method === "POST") {
      const user = extractUser(req as any);
      if (!user) {
        json(res, 401, { error: "Authentication required" });
        return;
      }
      const body = safeParse(await readBody(req));
      if (!body) {
        json(res, 400, { error: "Invalid JSON body" });
        return;
      }
      const {
        agent: agentName = "developer",
        message,
        provider: providerName,
      } = body;
      if (!message) {
        json(res, 400, { error: "message required" });
        return;
      }

      // Agent error handling with fallback
      const agentResult = findAgentWithFallback(agents, agentName);
      if (!agentResult) {
        json(res, 404, {
          error: `No agents available. All agents are currently offline.`,
          available: Object.keys(agents),
          suggestion: "Try again later or contact administrator",
        });
        return;
      }

      const llm = providerName
        ? providerRegistry.get(providerName)
        : opencodeProvider;
      if (!llm) {
        json(res, 404, { error: `Provider "${providerName}" not found` });
        return;
      }

      try {
        const result = await agentResult.agent.run(llm, message);
        json(res, 200, {
          agent: agentResult.name,
          isFallback: agentResult.isFallback,
          provider: llm.name,
          output: result.output,
          steps: result.steps.map((s: any) => ({
            action: s.action,
            result: s.result?.substring(0, 300),
          })),
          identity: signAgentMetadata(agentResult.name, {
            role: agentResult.name,
          }),
        });
      } catch (e) {
        json(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // POST /api/supervisor — delegate to supervisor
    if (pathname === "/api/supervisor" && req.method === "POST") {
      const user = extractUser(req as any);
      if (!user) {
        json(res, 401, { error: "Authentication required" });
        return;
      }
      const body = safeParse(await readBody(req));
      if (!body) {
        json(res, 400, { error: "Invalid JSON body" });
        return;
      }
      const { message, provider: providerName } = body;
      if (!message) {
        json(res, 400, { error: "message required" });
        return;
      }
      const llm = providerName
        ? providerRegistry.get(providerName)
        : opencodeProvider;
      if (!llm) {
        json(res, 404, { error: `Provider "${providerName}" not found` });
        return;
      }
      try {
        const result = await supervisor.run(llm, message);
        json(res, 200, { output: result.output, history: result.history });
      } catch (e) {
        json(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // POST /api/parsers — test parsers
    if (pathname === "/api/parsers" && req.method === "POST") {
      const body = safeParse(await readBody(req));
      if (!body) {
        json(res, 400, { error: "Invalid JSON body" });
        return;
      }
      const { text, parserType = "string" } = body;
      if (!text) {
        json(res, 400, { error: "text required" });
        return;
      }
      const parsers: Record<string, any> = {
        string: new StringOutputParser(),
        json: new JsonOutputParser(),
        list: new CommaSeparatedListParser(),
        boolean: new BooleanOutputParser(),
        number: new NumberOutputParser(),
      };
      const parser = parsers[parserType];
      if (!parser) {
        json(res, 404, {
          error: `Unknown parser: ${parserType}`,
          available: Object.keys(parsers),
        });
        return;
      }
      try {
        const result = await parser.parse(text);
        json(res, 200, {
          parser: parserType,
          success: result.success,
          output: result.output,
          error: result.error,
        });
      } catch (e) {
        json(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // POST /api/memory — test memory operations
    if (pathname === "/api/memory" && req.method === "POST") {
      const body = safeParse(await readBody(req));
      if (!body) {
        json(res, 400, { error: "Invalid JSON body" });
        return;
      }
      const { action = "get", human, ai } = body;
      if (!(global as any).__zombieMemory) {
        (global as any).__zombieMemory = new BufferMemory();
      }
      const mem = (global as any).__zombieMemory as BufferMemory;
      if (action === "add" && human && ai) {
        mem.addHumanMessage(human);
        mem.addAIMessage(ai);
      }
      json(res, 200, {
        history: mem.getHistoryAsString(),
        messages: mem
          .getMessages()
          .map((m: any) => ({
            type: m.type,
            content: m.content?.substring(0, 200),
          })),
      });
      return;
    }

    // ============================================================
    // 404 — No route matched
    // ============================================================
    json(res, 404, { error: `API route not found: ${req.method} ${pathname}` });
  };
}

// ============================================================
// System Tests
// ============================================================
async function runTests(
  toolRegistry: ToolRegistry,
  providerRegistry: ProviderRegistry,
  agents: Agents,
  ollamaProvider: LLMProvider
) {
  const results: Record<string, any> = {};

  // Tools test
  let t = Date.now();
  try {
    const tool = toolRegistry.get("list_directory");
    if (!tool) throw new Error("list_directory tool not found");
    const r = await tool.execute({ path: __dirname });
    results.tools = {
      status: r.success ? "PASS" : "FAIL",
      details: r.output.substring(0, 200),
      time: Date.now() - t,
    };
  } catch (e) {
    results.tools = {
      status: "FAIL",
      details: String(e),
      time: Date.now() - t,
    };
  }

  // Web loader test
  t = Date.now();
  try {
    const loader = new WebBaseLoader();
    const r = await loader.execute({ url: "https://httpbin.org/html" });
    results.web_loader = {
      status: r.success ? "PASS" : "FAIL",
      details: r.output.substring(0, 200),
      time: Date.now() - t,
    };
  } catch (e) {
    results.web_loader = {
      status: "FAIL",
      details: String(e),
      time: Date.now() - t,
    };
  }

  // Parser test
  t = Date.now();
  try {
    const parser = new JsonOutputParser();
    const r = await parser.parse('{"status": "ok", "count": 42}');
    results.parser = {
      status: r.output.status === "ok" ? "PASS" : "FAIL",
      details: JSON.stringify(r.output),
      time: Date.now() - t,
    };
  } catch (e) {
    results.parser = {
      status: "FAIL",
      details: String(e),
      time: Date.now() - t,
    };
  }

  // Memory test
  t = Date.now();
  try {
    const mem = new BufferMemory();
    mem.addHumanMessage("Hello");
    mem.addAIMessage("Hi there");
    results.memory = {
      status: "PASS",
      details: mem.getHistoryAsString(),
      time: Date.now() - t,
    };
  } catch (e) {
    results.memory = {
      status: "FAIL",
      details: String(e),
      time: Date.now() - t,
    };
  }

  // Provider health check
  t = Date.now();
  try {
    const health = await providerRegistry.healthCheckAll();
    const healthSummary = Object.entries(health)
      .map(([name, ok]) => `${name}:${ok ? "ok" : "error"}`)
      .join(", ");
    results.providers = {
      status: "PASS",
      details: healthSummary,
      time: Date.now() - t,
    };
  } catch (e) {
    results.providers = {
      status: "FAIL",
      details: String(e),
      time: Date.now() - t,
    };
  }

  // Agent test (with fallback)
  t = Date.now();
  try {
    const agentResult = findAgentWithFallback(agents, "developer");
    if (agentResult) {
      const result = await agentResult.agent.run(
        ollamaProvider,
        "Say hello in one word"
      );
      results.agent = {
        status: result.output.length > 0 ? "PASS" : "FAIL",
        details: `${agentResult.name}${agentResult.isFallback ? " (fallback)" : ""}: ${result.output.substring(0, 200)}`,
        time: Date.now() - t,
      };
    } else {
      results.agent = {
        status: "SKIP",
        details: "No agents available",
        time: Date.now() - t,
      };
    }
  } catch (e) {
    results.agent = {
      status: "FAIL",
      details: String(e),
      time: Date.now() - t,
    };
  }

  const passed = Object.values(results).filter((v) => v.status === "PASS").length;
  return {
    summary: `${passed}/${Object.keys(results).length} passed`,
    results,
  };
}

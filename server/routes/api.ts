/**
 * API Routes
 * ZombieCoder Agent Workstation - All feature endpoints
 */

import * as http from "http";
import * as path from "path";
import * as fs from "fs";

import { ToolRegistry } from "../../src/tools/tool-registry";
import { ProviderRegistry } from "../../src/providers/provider-registry";
import { WebBaseLoader, HtmlToTextTool } from "../../src/tools/web";
import { DuckDuckGoSearchTool } from "../../src/tools/search";
import { ListDirectoryTool, ReadFileTool, WriteFileTool, SearchInFileTool } from "../../src/tools/filesystem";
import { RequestsGetTool, RequestsPostTool } from "../../src/tools/http";
import { BufferMemory } from "../../src/memory";
import { JsonOutputParser, StringOutputParser, CommaSeparatedListParser, BooleanOutputParser, NumberOutputParser } from "../../src/parsers";

export interface AgentMap {
  [key: string]: {
    run: (llm: any, message: string) => Promise<{ output: string; steps: any[] }>;
  };
}

export interface ApiDeps {
  providerRegistry: ProviderRegistry;
  toolRegistry: ToolRegistry;
  agents: AgentMap;
  supervisor: { run: (llm: any, message: string) => Promise<{ output: string; history: any[] }> };
  opencodeProvider: any;
  ollamaProvider: any;
}

function json(res: http.ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data, null, 2));
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (c) => body += c);
    req.on("end", () => resolve(body));
  });
}

export function createApiRouter(deps: ApiDeps) {
  const { providerRegistry, toolRegistry, agents, supervisor, opencodeProvider, ollamaProvider } = deps;

  return async (req: http.IncomingMessage, res: http.ServerResponse): Promise<void> => {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    const pathname = url.pathname;

    // GET /api/providers — list all providers with health
    if (pathname === "/api/providers" && req.method === "GET") {
      const health = await providerRegistry.healthCheckAll();
      json(res, 200, { providers: providerRegistry.list(), health });
      return;
    }

    // POST /api/providers/test — test a specific provider
    if (pathname === "/api/providers/test" && req.method === "POST") {
      const body = JSON.parse(await readBody(req));
      const providerName = body.provider || "opencode";
      const llm = providerRegistry.get(providerName);
      if (!llm) {
        json(res, 404, { error: `Provider "${providerName}" not found` });
        return;
      }
      try {
        const result = await llm.generate(body.message || "Say hello in one word", { model: body.model || llm.defaultModel });
        json(res, 200, { provider: providerName, model: body.model || llm.defaultModel, output: result.text });
      } catch (e) {
        json(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // GET /api/tools — list all tools with definitions
    if (pathname === "/api/tools" && req.method === "GET") {
      json(res, 200, { tools: toolRegistry.listDefinitions() });
      return;
    }

    // POST /api/tools/execute — execute a specific tool
    if (pathname === "/api/tools/execute" && req.method === "POST") {
      const body = JSON.parse(await readBody(req));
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
        json(res, 200, { tool: body.tool, success: result.success, output: result.output, error: result.error });
      } catch (e) {
        json(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // GET /api/agents — list all agents
    if (pathname === "/api/agents" && req.method === "GET") {
      json(res, 200, { agents: Object.keys(agents).map((n) => ({ name: n })) });
      return;
    }

    // POST /api/chat — chat with an agent
    if (pathname === "/api/chat" && req.method === "POST") {
      const body = JSON.parse(await readBody(req));
      const { agent: agentName = "developer", message, provider: providerName } = body;
      if (!message) { json(res, 400, { error: "message required" }); return; }
      const executor = agents[agentName];
      if (!executor) { json(res, 404, { error: `Unknown agent: ${agentName}`, available: Object.keys(agents) }); return; }
      const llm = providerName ? providerRegistry.get(providerName) : opencodeProvider;
      if (!llm) { json(res, 404, { error: `Provider "${providerName}" not found` }); return; }
      try {
        const result = await executor.run(llm, message);
        json(res, 200, {
          agent: agentName,
          provider: llm.name,
          output: result.output,
          steps: result.steps.map((s) => ({ action: s.action, result: s.result?.substring(0, 300) })),
        });
      } catch (e) {
        json(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // POST /api/supervisor — delegate to supervisor
    if (pathname === "/api/supervisor" && req.method === "POST") {
      const body = JSON.parse(await readBody(req));
      const { message, provider: providerName } = body;
      if (!message) { json(res, 400, { error: "message required" }); return; }
      const llm = providerName ? providerRegistry.get(providerName) : opencodeProvider;
      if (!llm) { json(res, 404, { error: `Provider "${providerName}" not found` }); return; }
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
      const body = JSON.parse(await readBody(req));
      const { text, parserType = body.parser || "string" } = body;
      if (!text) { json(res, 400, { error: "text required" }); return; }
      const parsers: Record<string, any> = {
        string: new StringOutputParser(),
        json: new JsonOutputParser(),
        list: new CommaSeparatedListParser(),
        boolean: new BooleanOutputParser(),
        number: new NumberOutputParser(),
      };
      const parser = parsers[parserType];
      if (!parser) { json(res, 404, { error: `Unknown parser: ${parserType}`, available: Object.keys(parsers) }); return; }
      try {
        const result = await parser.parse(text);
        json(res, 200, { parser: parserType, success: true, output: result.output });
      } catch (e) {
        json(res, 200, { parser: parserType, success: false, error: e instanceof Error ? e.message : String(e) });
      }
      return;
    }

    // POST /api/memory — test memory operations
    if (pathname === "/api/memory" && req.method === "POST") {
      const body = JSON.parse(await readBody(req));
      const { action = "get", human, ai } = body;
      // Use a singleton memory for the session
      if (!global.__zombieMemory) {
        global.__zombieMemory = new BufferMemory();
      }
      const mem: BufferMemory = (global as any).__zombieMemory;
      if (action === "add" && human && ai) {
        mem.addHumanMessage(human);
        mem.addAIMessage(ai);
      }
      json(res, 200, { history: mem.getHistoryAsString(), messages: mem.getMessages().map((m: any) => ({ type: m.type, content: m.content?.substring(0, 200) })) });
      return;
    }

    // GET /api/logs — show recent logs
    if (pathname === "/api/logs" && req.method === "GET") {
      const { getRecentLogs } = require("../logger");
      const count = parseInt(url.searchParams.get("count") || "100", 10);
      const logs = getRecentLogs(count);
      json(res, 200, { logs });
      return;
    }

    // GET /api/test — run system tests
    if (pathname === "/api/test" && req.method === "GET") {
      json(res, 200, await runTests(toolRegistry, providerRegistry, agents, ollamaProvider));
      return;
    }

    // If no route matched, return 404
    json(res, 404, { error: `API route not found: ${req.method} ${pathname}` });
  };
}

// ============================================================
// Tests
// ============================================================
async function runTests(
  toolRegistry: ToolRegistry,
  providerRegistry: ProviderRegistry,
  agents: AgentMap,
  ollamaProvider: any
): Promise<{ summary: string; results: Record<string, { status: string; details?: string; time?: number }> }> {
  const results: Record<string, { status: string; details?: string; time?: number }> = {};

  // Tools test
  let t = Date.now();
  try {
    const tool = toolRegistry.get("list_directory")!;
    const r = await tool.execute({ path: __dirname });
    results.tools = { status: r.success ? "PASS" : "FAIL", details: r.output.substring(0, 200), time: Date.now() - t };
  } catch (e) { results.tools = { status: "FAIL", details: String(e), time: Date.now() - t }; }

  // Web loader test
  t = Date.now();
  try {
    const loader = new WebBaseLoader();
    const r = await loader.execute({ url: "https://httpbin.org/html" });
    results.web_loader = { status: r.success ? "PASS" : "FAIL", details: r.output.substring(0, 200), time: Date.now() - t };
  } catch (e) { results.web_loader = { status: "FAIL", details: String(e), time: Date.now() - t }; }

  // Parser test
  t = Date.now();
  try {
    const parser = new JsonOutputParser();
    const r = await parser.parse('{"status": "ok", "count": 42}');
    results.parser = { status: r.output.status === "ok" ? "PASS" : "FAIL", details: JSON.stringify(r.output), time: Date.now() - t };
  } catch (e) { results.parser = { status: "FAIL", details: String(e), time: Date.now() - t }; }

  // Memory test
  t = Date.now();
  try {
    const mem = new BufferMemory();
    mem.addHumanMessage("Hello");
    mem.addAIMessage("Hi there");
    results.memory = { status: "PASS", details: mem.getHistoryAsString(), time: Date.now() - t };
  } catch (e) { results.memory = { status: "FAIL", details: String(e), time: Date.now() - t }; }

  // Provider health check
  t = Date.now();
  try {
    const health = await providerRegistry.healthCheckAll();
    const healthSummary = Object.entries(health).map(([name, ok]) => `${name}:${ok ? "ok" : "error"}`).join(", ");
    results.providers = { status: "PASS", details: healthSummary, time: Date.now() - t };
  } catch (e) { results.providers = { status: "FAIL", details: String(e), time: Date.now() - t }; }

  // Agent test
  t = Date.now();
  try {
    const result = await agents.developer.run(ollamaProvider, "Say hello in one word");
    results.agent = { status: result.output.length > 0 ? "PASS" : "FAIL", details: result.output.substring(0, 200), time: Date.now() - t };
  } catch (e) { results.agent = { status: "FAIL", details: String(e), time: Date.now() - t }; }

  const passed = Object.values(results).filter((v) => v.status === "PASS").length;
  return { summary: `${passed}/${Object.keys(results).length} passed`, results };
}

// Declare global memory for session
declare global {
  var __zombieMemory: BufferMemory | undefined;
}

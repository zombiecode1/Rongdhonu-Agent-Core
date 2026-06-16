# ZombieCoder Agent Workstation — Architecture

## Overview

A multi-agent AI workstation that orchestrates LLM providers, tools, memory, and
specialized agents through a unified HTTP API. Built entirely in TypeScript with
zero external framework dependencies (no Express, no LangChain — pure Node.js).

```
┌─────────────────────────────────────────────────────┐
│                   HTTP Server (15600)                 │
│  ┌───────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │  Static   │  │   API Router │  │   Dashboard  │  │
│  │  Assets   │  │  (api.ts)    │  │  (public/)   │  │
│  └───────────┘  └──────┬───────┘  └──────────────┘  │
│                        │                              │
└────────────────────────┼──────────────────────────────┘
                         │
              ┌──────────┴──────────┐
              │                     │
     ┌────────▼────────┐   ┌───────▼────────┐
     │   Supervisor     │   │   Agent(s)     │
     │  (multi-agent    │   │  (AgentExecutor)│
     │   coordinator)   │   │                 │
     └────────┬────────┘   └───────┬─────────┘
              │                    │
     ┌────────▼────────────────────▼─────────┐
     │         LLM Provider Interface          │
     │  ┌──────────┐ ┌──────────┐ ┌────────┐ │
     │  │ OpenCode │ │  Ollama  │ │ Google │ │
     │  └──────────┘ └──────────┘ └────────┘ │
     └────────────────┬──────────────────────┘
                      │
     ┌────────────────▼──────────────────────┐
     │          Tool Registry                 │
     │  ┌──────┐ ┌──────┐ ┌────┐ ┌───────┐  │
     │  │Filesys│ │ HTTP │ │Web │ │Search │  │
     │  └──────┘ └──────┘ └────┘ └───────┘  │
     └────────────────┬──────────────────────┘
                      │
     ┌────────────────▼──────────────────────┐
     │         Memory System                  │
     │  ┌──────┐ ┌──────────┐ ┌───────────┐ │
     │  │Buffer│ │  Window  │ │  Summary  │ │
     │  └──────┘ └──────────┘ └───────────┘ │
     └────────────────────────────────────────┘
```

## Core Layers

### 1. Server Layer (`server/index.ts`)
- Pure Node.js `http` module (no Express)
- Custom router for API vs static routes
- Static file server for dashboard (`server/public/`)
- CORS support for browser clients
- Manual `.env` parser (no dotenv dependency)

### 2. LLM Provider Layer (`src/providers/`, `src/llm-interface/`)
- **Provider Interface** (`provider.ts`): Abstract contract for all LLM backends
- **OpenCodeProvider**: OpenAI-compatible API (`/zen/v1/chat/completions`)
- **OllamaProvider**: Local LLM via Ollama API (`/api/generate`)
- **GoogleProvider**: Google Gemini API
- **ProviderRegistry**: Priority-based provider management with fallback chain

### 3. Tool System (`src/tools/`)
- **ToolBase**: Abstract `BaseTool` with `ToolDefinition` + `ToolResult`
- **ToolRegistry**: Map-based tool management with batch execution
- **9 Built-in Tools**:
  | Tool | Module | Description |
  |------|--------|-------------|
  | `list_directory` | filesystem | List directory contents |
  | `read_file` | filesystem | Read file contents |
  | `write_file` | filesystem | Write/create files |
  | `search_in_file` | filesystem | Regex search in files |
  | `requests_get` | http | HTTP GET requests |
  | `requests_post` | http | HTTP POST requests |
  | `web_base_loader` | web | Web page content extraction |
  | `html_to_text` | web | HTML-to-text conversion |
  | `duckduckgo_search` | search | Web search via DuckDuckGo |

### 4. Agent System (`src/agent/`)
- **AgentExecutor**: Single-agent loop with LLM + tool orchestration
- **Execution Loop**: `buildContext → LLM.generate → parseResponse → tool.execute → repeat/done`
- **Protocol**: LLM responds with `THOUGHT:`, `TOOL:`, `ARGS:`, `FINAL_ANSWER:` markers
- **5 Specialized Agents**:
  - `architect` (SolutionArchitectAgent)
  - `developer` (DevelopmentEngineerAgent)
  - `qa` (QualityAssuranceAgent)
  - `docs` (DocumentationAgent)
  - `ops` (OperationsAgent)

### 5. Supervisor (`src/supervisor/`)
- **SupervisorAgent**: Routes tasks to specialized sub-agents via LLM decision
- **Protocol**: LLM responds with `AGENT:`, `REASON:`, `INPUT:`, or `FINISH:`
- **Round Limit**: configurable max rounds (default: 5)

### 6. Memory System (`src/memory/`)
- **BufferMemory**: Full conversation history with optional cap
- **BufferWindowMemory**: Sliding window (last N messages)
- **SummaryMemory**: Summary + recent messages hybrid

### 7. Parser System (`src/parsers/`)
- **5 Parsers**: String, JSON, CommaSeparatedList, Boolean, Number
- All implement `BaseOutputParser<T>` with `parse()` + `getFormatInstructions()`

### 8. Logger (`server/logger.ts`)
- JSON-structured log entries
- Dual output: console + file (`logs/server.log`)
- Log levels: INFO, WARN, ERROR, DEBUG
- Recent logs retrieval via `/api/logs`

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| No Express | Keep dependency-free; full control over request lifecycle |
| Manual .env parsing | Avoid dotenv dependency; simple key=value parser |
| Regex-based agent protocol | Simple, predictable, works with any LLM |
| Priority-based providers | Fallback chain for resilience |
| Tool Registry pattern | Loose coupling between agents and tools |
| Session memory via global | Simple single-user persistence (no DB) |

## Data Flow

```
User Request → HTTP Server → API Router
  → (if API) → Route Handler
    → Provider.generate() → LLM Response
    → AgentExecutor.run() → Tool Execution Loop
    → Memory.addMessage() → History Update
  → JSON Response

System Test → /api/test
  → Tool.execute() → PASS/FAIL
  → Parser.parse() → PASS/FAIL
  → Memory operations → PASS/FAIL
  → Provider.healthCheck() → PASS/FAIL
  → Agent.run() → PASS/FAIL
```

## Security

- Directory traversal protection in static file server
- CORS restricted to standard headers
- No user authentication (local-first design)
- API keys stored in `.env` (excluded from git via `.gitignore`)

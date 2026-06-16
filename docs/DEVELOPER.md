# ZombieCoder Agent Workstation — Developer Guide

## Prerequisites

- **Node.js** >= 18.0.0
- **npm** or **yarn**
- **TypeScript** 5.x (install: `npm install -g typescript`)
- **Ollama** (optional, for local LLM) — [ollama.ai](https://ollama.ai)
- **OpenCode API key** (optional, for cloud LLM)

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with your API keys

# 3. Run the server
npm run dev

# 4. Check health
curl http://localhost:15600/health

# 5. Open dashboard
open http://localhost:15600/dashboard
```

## Project Structure

```
zombiecoder/
├── server/                  # HTTP Server & Routes
│   ├── index.ts            # Entry point, request handler, static server
│   ├── logger.ts           # Structured logging (console + file)
│   ├── routes/
│   │   └── api.ts          # All API route handlers
│   └── public/             # Dashboard assets
│       ├── index.html
│       └── app.js
├── src/                    # Core Library
│   ├── index.ts            # Library entry
│   ├── agent/              # Agent execution engine
│   │   ├── agent-executor.ts
│   │   └── index.ts
│   ├── llm-interface/      # Provider contract
│   │   ├── provider.ts     # LLMProvider interface
│   │   └── index.ts
│   ├── memory/             # Memory systems
│   │   ├── memory.ts       # BufferMemory, BufferWindowMemory, SummaryMemory
│   │   └── index.ts
│   ├── parsers/            # Output parsers
│   │   ├── parsers.ts      # 5 parser implementations
│   │   └── index.ts
│   ├── providers/          # LLM provider implementations
│   │   ├── opencode-provider.ts
│   │   ├── ollama-provider.ts
│   │   ├── google-provider.ts
│   │   ├── provider-registry.ts
│   │   └── index.ts
│   ├── supervisor/         # Multi-agent coordinator
│   │   ├── supervisor.ts
│   │   └── index.ts
│   └── tools/              # Tool implementations
│       ├── tool-base.ts
│       ├── tool-registry.ts
│       ├── filesystem/     # ListDirectoryTool, ReadFileTool, etc.
│       ├── http/           # RequestsGetTool, RequestsPostTool
│       ├── web/            # WebBaseLoader, HtmlToTextTool
│       └── search/         # DuckDuckGoSearchTool
├── docs/                   # Documentation
├── logs/                   # Server logs (auto-created)
│   └── server.log
├── .env                    # Environment variables (gitignored)
├── .env.example            # Example environment config
├── tsconfig.json
├── jest.config.js
└── package.json
```

## Key Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start server with ts-node |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Start compiled server |
| `npm test` | Run Jest tests |
| `npm run lint` | TypeScript type checking |

## Adding a New Provider

1. Create a file in `src/providers/` implementing `LLMProvider`:
```typescript
import type { LLMProvider, LLMGenerateOptions, LLMGenerateResult, LLMProviderConfig } from "../llm-interface/provider";

export class MyProvider implements LLMProvider {
  readonly name = "my-provider";
  readonly defaultModel: string;
  constructor(config: LLMProviderConfig) {
    this.config = config;
    this.defaultModel = config.defaultModel;
  }
  async generate(prompt: string, options?: LLMGenerateOptions): Promise<LLMGenerateResult> { ... }
  async stream?(prompt: string, options?: LLMGenerateOptions): AsyncGenerator<...> { ... }
  async listModels(): Promise<string[]> { ... }
  async healthCheck(): Promise<boolean> { ... }
  getConfig(): LLMProviderConfig { ... }
}
```

2. Register in `server/index.ts`:
```typescript
const myProvider = new MyProvider({ name: "my-provider", ... });
providerRegistry.register(myProvider, 1);
```

## Adding a New Tool

1. Create a class extending `BaseTool` in `src/tools/`:
```typescript
import { BaseTool, ToolDefinition, ToolResult } from "../tool-base";

export class MyTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "my_tool",
    description: "What my tool does",
    parameters: {
      input: { type: "string", description: "Input parameter", required: true },
    },
  };
  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const result = await doSomething(input.input as string);
      return { success: true, output: result };
    } catch (e) {
      return { success: false, output: "", error: String(e) };
    }
  }
}
```

2. Register in `server/index.ts`:
```typescript
toolRegistry.register(new MyTool());
```

## Testing

### Unit Tests
```bash
npm test
```
Tests use Jest with ts-jest. Test files go next to source as `*.test.ts`.

### Manual API Testing
```bash
# Health
curl http://localhost:15600/health

# Test all components
curl http://localhost:15600/api/test

# Chat with an agent
curl -X POST http://localhost:15600/api/chat \
  -H "Content-Type: application/json" \
  -d '{"agent":"developer","message":"List files in /tmp"}'

# Execute a tool directly
curl -X POST http://localhost:15600/api/tools/execute \
  -H "Content-Type: application/json" \
  -d '{"tool":"list_directory","args":{"path":"/tmp"}}'
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `15600` | Server port |
| `HOST` | `0.0.0.0` | Server bind address |
| `OPENCODE_API_KEY` | — | OpenCode API key |
| `OPENCODE_API_BASE` | `https://opencode.ai/zen/v1` | OpenCode API endpoint |
| `OLLAMA_API_KEY` | — | Ollama API key (local-bypass) |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:5010` | Ollama server URL |
| `OLLAMA_MODEL` | `qwen2.5-coder:3b` | Default Ollama model |

## Production Deployment

```bash
# Build TypeScript
npm run build

# Start compiled version
node dist/server/index.js

# Or use PM2
pm2 start dist/server/index.js --name zombiecoder
```

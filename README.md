# ZombieCoder Agent Workstation

**Codename: Rongdhonu Agent Core** (রংধনু এজেন্ট কোর)

Where code and conversation meet — a multi-agent AI workstation built in
TypeScript with zero external framework dependencies.

```
╔═══════════════════════════════════════════════════════════╗
║           ZombieCoder Agent Workstation v2.0              ║
╠═══════════════════════════════════════════════════════════╣
║  Owner:     Sahon Srabon | Developer Zone                 ║
║  Location:  Dhaka, Bangladesh                             ║
║  Contact:   infi@zombiecoder.my.id                        ║
║  License:   Proprietary                                   ║
╚═══════════════════════════════════════════════════════════╝
```

## Quick Start

```bash
npm install
cp .env.example .env     # Edit with your API keys
npm run dev              # Start server on port 15600
curl http://localhost:15600/health
```

## Architecture

```
HTTP Server (15600)
  ├── /api/*     → API Router (providers, tools, agents, chat, parsers, memory)
  ├── /dashboard → Browser-based test UI
  └── /health    → System status

Core Engine
  ├── Providers     → OpenCode / Ollama / Google
  ├── Agents        → architect, developer, qa, docs, ops
  ├── Supervisor    → Multi-agent coordinator
  ├── Tools         → 9 tools (filesystem, HTTP, web, search)
  ├── Memory        → Buffer / Window / Summary
  └── Parsers       → String / JSON / List / Boolean / Number
```

## Documentation

| File | Description |
|------|-------------|
| `docs/ARCHITECTURE.md` | System architecture & design |
| `docs/API.md` | Complete API reference |
| `docs/AGENTS.md` | Agent system, prompts & supervisor |
| `docs/DEVELOPER.md` | Setup guide, project structure, adding features |
| `docs/MEMORY_PARSERS.md` | Memory & parser system |
| `project-memory.json` | Project context & state for AI assistants |

## Project Status

| Status | Component |
|--------|-----------|
| ✅ | HTTP Server with static file serving |
| ✅ | 3 LLM Providers (OpenCode, Ollama, Google) |
| ✅ | 5 Specialized Agents with ReAct loop |
| ✅ | Supervisor for multi-agent orchestration |
| ✅ | 9 Tools across 4 categories |
| ✅ | 3 Memory implementations |
| ✅ | 5 Output parsers |
| ✅ | Structured logging (file + console) |
| ✅ | Dashboard (browser UI) |
| ⏳ | SQL tools (implemented, not registered) |
| ⏳ | Unit tests |
| ⏳ | Response normalizer |
| ⏳ | Authentication / session management |

---

*Developer Zone — Dhaka, Bangladesh — © 2026 ZombieCoder*

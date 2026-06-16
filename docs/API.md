# ZombieCoder Agent Workstation — API Reference

Base URL: `http://localhost:15600`

## Health

### `GET /health`

System health and status.

**Response:**
```json
{
  "status": "ok",
  "name": "ZombieCoder Agent Workstation",
  "version": "2.0.0",
  "uptime": 123.45,
  "providers": ["opencode", "ollama"],
  "tools": ["list_directory", "read_file", "write_file", "search_in_file", "requests_get", "requests_post", "web_base_loader", "html_to_text", "duckduckgo_search"],
  "agents": ["architect", "developer", "qa", "docs", "ops"],
  "dashboard": "/dashboard",
  "logs": "/api/logs"
}
```

---

## Providers

### `GET /api/providers`

List all registered providers with health status.

**Response:**
```json
{
  "providers": ["opencode", "ollama"],
  "health": {
    "opencode": true,
    "ollama": true
  }
}
```

### `POST /api/providers/test`

Test a specific provider with a message.

**Request:**
```json
{
  "provider": "opencode",
  "message": "Say hello in one word",
  "model": "mimo-v2.5-free"
}
```

**Response:**
```json
{
  "provider": "opencode",
  "model": "mimo-v2.5-free",
  "output": "Hello!"
}
```

---

## Tools

### `GET /api/tools`

List all registered tools with their definitions.

**Response:**
```json
{
  "tools": [
    {
      "name": "list_directory",
      "description": "List files and directories...",
      "parameters": {
        "path": {
          "type": "string",
          "description": "Directory path to list",
          "required": true
        }
      }
    }
  ]
}
```

### `POST /api/tools/execute`

Execute a specific tool.

**Request:**
```json
{
  "tool": "list_directory",
  "args": { "path": "/tmp" }
}
```

**Response:**
```json
{
  "tool": "list_directory",
  "success": true,
  "output": "file1.txt\nfile2.txt\n"
}
```

---

## Agents

### `GET /api/agents`

List available agents.

**Response:**
```json
{
  "agents": [
    { "name": "architect" },
    { "name": "developer" },
    { "name": "qa" },
    { "name": "docs" },
    { "name": "ops" }
  ]
}
```

### `POST /api/chat`

Chat with a specific agent.

**Request:**
```json
{
  "agent": "developer",
  "message": "Create a simple Express server",
  "provider": "opencode"
}
```

**Response:**
```json
{
  "agent": "developer",
  "provider": "opencode",
  "output": "Here's the code...",
  "steps": [
    {
      "action": { "tool": "write_file", "args": { "path": "server.js", "content": "..." } },
      "result": "File written successfully"
    }
  ]
}
```

---

## Supervisor

### `POST /api/supervisor`

Delegate a task to the supervisor (routes to the best agent).

**Request:**
```json
{
  "message": "Review and refactor the auth module",
  "provider": "opencode"
}
```

**Response:**
```json
{
  "output": "Final result after multi-agent collaboration",
  "history": [
    { "agent": "architect", "input": "Review auth module architecture", "output": "..." },
    { "agent": "developer", "input": "Refactor based on architecture review", "output": "..." }
  ]
}
```

---

## Parsers

### `POST /api/parsers`

Test an output parser.

**Request:**
```json
{
  "parser": "json",
  "text": "{\"name\": \"test\"}"
}
```

**Response:**
```json
{
  "parser": "json",
  "success": true,
  "output": { "name": "test" }
}
```

**Available parsers:** `string`, `json`, `list`, `boolean`, `number`

---

## Memory

### `POST /api/memory`

Test or manipulate conversation memory.

**Request (add messages):**
```json
{
  "action": "add",
  "human": "Hello",
  "ai": "Hi there!"
}
```

**Request (get history):**
```json
{
  "action": "get"
}
```

**Response:**
```json
{
  "history": "Human: Hello\nAI: Hi there!",
  "messages": [
    { "type": "human", "content": "Hello" },
    { "type": "ai", "content": "Hi there!" }
  ]
}
```

---

## Logs

### `GET /api/logs`

Retrieve recent server logs.

**Query Parameters:**
- `count` (number, default: 100) — Number of log lines

**Response:**
```json
{
  "logs": [
    "[2026-06-16T01:31:00.074Z] INFO | SYSTEM startup | 0 | 0ms | 127.0.0.1 | Server started on port 15600"
  ]
}
```

---

## System Test

### `GET /api/test`

Run comprehensive system tests (tools, providers, parsers, memory, agents).

**Response:**
```json
{
  "summary": "4/6 passed",
  "results": {
    "tools": { "status": "PASS", "details": "file1.txt\nfile2.txt", "time": 5 },
    "parser": { "status": "PASS", "details": "{\"status\":\"ok\",\"count\":42}", "time": 1 },
    "memory": { "status": "PASS", "details": "Human: Hello\nAI: Hi there", "time": 1 },
    "providers": { "status": "PASS", "details": "opencode:ok, ollama:ok", "time": 1200 },
    "agent": { "status": "FAIL", "details": "Timeout connecting to Ollama", "time": 30000 }
  }
}
```

---

## Dashboard

### `GET /dashboard`

Browser-based test UI for all endpoints. Serves static files from `server/public/`.

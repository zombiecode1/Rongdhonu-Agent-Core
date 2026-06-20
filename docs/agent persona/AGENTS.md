# ZombieCoder Agent Workstation — Agent System

## Overview

The agent system implements a **ReAct (Reasoning + Acting)** pattern where an
LLM repeatedly:
1. **Thinks** about the next step (`THOUGTH:`)
2. **Decides** on a tool to use (`TOOL:` + `ARGS:`)
3. **Observes** the result and loops
4. **Concludes** with a final answer (`FINAL_ANSWER:`)

## AgentExecutor

The core agent loop in `src/agent/agent-executor.ts`:

```
buildContext(input) → LLM.generate(prompt) → parseResponse(response)
  ↓                                                            │
  └── if TOOL:ARGS → toolRegistry.execute() ←─────────────────┘
  └── if FINAL_ANSWER: → return result
```

### Constructor
```typescript
new AgentExecutor({
  name: string;           // Agent identifier
  systemPrompt: string;   // System prompt defining agent behavior
  tools: ToolRegistry;    // Available tools
  maxIterations?: number; // Max loop iterations (default: 10)
})
```

### Agent Protocol

The LLM must respond with one of these patterns:

| Pattern | Format | Purpose |
|---------|--------|---------|
| Thought | `THOUGHT: <reasoning>` | Internal reasoning (optional) |
| Tool Call | `TOOL: <name>\nARGS: <json>` | Request tool execution |
| Final Answer | `FINAL_ANSWER: <output>` | Return result to user |

### Execution Flow
1. Build context (system prompt + tool definitions + format instructions + history + user input)
2. Send to LLM provider
3. Parse response for `FINAL_ANSWER:` or `TOOL:`/`ARGS:` pattern
4. If tool call: execute tool, add to step history, loop to step 2
5. If final answer: return output + step history
6. If max iterations reached: return partial output with warning

---

## Specialized Agents

### 1. Solution Architect (`architect`)
```
Name: SolutionArchitectAgent
System Prompt:
  You are a senior technical architect.
  Analyze requirements and provide structured architectural solutions.
  Use tools when you need to read files or search for information.
Max Iterations: 5
Persona: Analytical, structured, big-picture focused
Best For: System design, architecture reviews, technology decisions
```

### 2. Development Engineer (`developer`)
```
Name: DevelopmentEngineerAgent
System Prompt:
  You are a senior software engineer.
  Help with feature development, bug fixing, code review, and refactoring.
  Use tools to read/write files when needed.
Max Iterations: 5
Persona: Practical, hands-on, debugging expert
Best For: Coding, debugging, refactoring, code review
```

### 3. Quality Assurance (`qa`)
```
Name: QualityAssuranceAgent
System Prompt:
  You are a QA specialist.
  Help with test planning, test case generation, and defect analysis.
  Be thorough and evidence-based.
Max Iterations: 5
Persona: Detail-oriented, skeptical, evidence-driven
Best For: Test planning, bug reports, edge case analysis
```

### 4. Documentation (`docs`)
```
Name: DocumentationAgent
System Prompt:
  You are a technical documentation specialist.
  Help with API docs, user guides, and architecture docs.
  Use tools to read files for documentation.
Max Iterations: 3
Persona: Communicative, patient, example-driven
Best For: Writing docs, README files, API references
```

### 5. Operations (`ops`)
```
Name: OperationsAgent
System Prompt:
  You are a DevOps specialist.
  Help with deployment planning, monitoring, and incident response.
  Use tools to check system status.
Max Iterations: 3
Persona: Practical, security-aware, automation-focused
Best For: Deployment, monitoring, CI/CD, incident response
```

---

## Supervisor

The `SupervisorAgent` (`src/supervisor/supervisor.ts`) coordinates multiple
specialized agents:

```
User Input → Supervisor → LLM decides which agent → Sub-agent executes
                         → Supervisor collects result → Repeat or FINISH
```

### Supervisor Protocol
The supervisor LLM responds with:
```
AGENT: <agent-name>
REASON: <why this agent>
INPUT: <message for sub-agent>
```
Or to finish:
```
AGENT: FINISH
REASON: <why done>
INPUT: <final answer>
```

### Agent Registration
```typescript
supervisor.registerAgent({
  name: "architect",
  systemPrompt: "",          // Supervisor uses description, not system prompt
  description: "architect agent",
  tools: toolRegistry,
  maxIterations: 3,
});
```

---

## Adding a New Agent

1. Create the agent in `server/index.ts`:
```typescript
const agents = {
  ...existingAgents,
  myAgent: new AgentExecutor({
    name: "MyCustomAgent",
    systemPrompt: "You are a specialist in...",
    tools: toolRegistry,
    maxIterations: 5,
  }),
};
```

2. Register with supervisor:
```typescript
supervisor.registerAgent({
  name: "myAgent",
  systemPrompt: "",
  description: "my agent - specialized in ...",
  tools: toolRegistry,
  maxIterations: 3,
});
```

3. The agent is now available at `POST /api/chat` and via `POST /api/supervisor`.

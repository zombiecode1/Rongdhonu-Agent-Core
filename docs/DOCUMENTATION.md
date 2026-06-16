# ZombieCoder Agent Workstation
## সম্পূর্ণ টেকনিক্যাল ডকুমেন্টেশন

**Version:** 2.0.0
**Author:** Sahon Srabon
**Last Updated:** 2026-06-16

---

## সূচিপত্র

1. [প্রজেক্ট পরিচিতি](#১-প্রজেক্ট-পরিচিতি)
2. [আর্কিটেকচার বিশ্লেষণ](#২-আর্কিটেকচার-বিশ্লেষণ)
3. [LangChain vs ZombieCoder তুলনা](#৩-langchain-vs-zombiecoder-তুলনা)
4. [এজেন্ট সিস্টেম](#৪-এজেন্ট-সিস্টেম)
5. [টুল সিস্টেম](#৫-টুল-সিস্টেম)
6. [মেমরি সিস্টেম](#৬-মেমরি-সিস্টেম)
7. [চেইন সিস্টেম](#৭-চেইন-সিস্টেম)
8. [API কন্ট্রোলার](#৮-api-কন্ট্রোলার)
9. [বর্তমান সমস্যা ও সমাধান](#৯-বর্তমান-সমস্যা-ও-সমাধান)
10. [ভবিষ্যৎ পরিকল্পনা](#১০-ভবিষ্যৎ-পরিকল্পনা)

---

## ১. প্রজেক্ট পরিচিতি

### ১.১ ZombieCoder কী?

ZombieCoder একটি **Multi-Agent AI Workstation** যেটি বিভিন্ন LLM প্রোভাইডারকে একীভূত করে বিশেষায়িত এজেন্ট তৈরি করে। এটি মূলত একটি **prompt-wrapper** আর্কিটেকচার ভিত্তিক যেখানে:

- **5টি বিশেষায়িত এজেন্ট** আছে (Architect, Developer, QA, Docs, Ops)
- **Dual-controller** প্যাটার্ন ব্যবহার করে (OpenCode + UniversalLLM)
- **Fallback mechanism** আছে (একটি ফেইল হলে অন্যটি কাজ করে)

### ১.২ বর্তমান অবস্থা

| বৈশিষ্ট্য | অবস্থা | মন্তব্য |
|-----------|--------|---------|
| Agent Logic | নেই | শুধু prompt→response |
| Tool Use | নেই | LLM-কে tool call করানো হয় না |
| Memory | নেই | Conversation history সংরক্ষিত হয় না |
| Chain | নেই | Multi-step reasoning নেই |
| Streaming | নেই | শুধু sync response |
| Error Handling | সীমিত | try/catch + fallback |

---

## ২. আর্কিটেকচার বিশ্লেষণ

### ২.১ বর্তমান আর্কিটেকচার

```
┌─────────────────────────────────────────────────┐
│                 LangChainAgent                   │
│                 (index.ts)                       │
├─────────────────────────────────────────────────┤
│                                                  │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐       │
│  │Architect │ │Developer │ │   QA     │       │
│  │  Agent   │ │  Agent   │ │  Agent   │       │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘       │
│       │             │             │             │
│  ┌────┴─────┐ ┌────┴─────┐ ┌────┴─────┐       │
│  │OpenCode  │ │OpenCode  │ │OpenCode  │       │
│  │Controller│ │Controller│ │Controller│       │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘       │
│       │             │             │             │
│  ┌────┴─────┐ ┌────┴─────┐ ┌────┴─────┐       │
│  │Universal │ │Universal │ │Universal │       │
│  │LLM Ctrl  │ │LLM Ctrl  │ │LLM Ctrl  │       │
│  └──────────┘ └──────────┘ └──────────┘       │
│                                                  │
└─────────────────────────────────────────────────┘
```

**সমস্যা:** প্রতিটি agent স্বাধীনভাবে কাজ করে, কোনো inter-agent communication নেই।

### ২.২ কেমন হওয়া উচিত (LangChain-inspired)

```
┌─────────────────────────────────────────────────────────┐
│                    Agent Workstation                     │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────────────────────────────────────────┐   │
│  │              Supervisor Agent                     │   │
│  │         (Routes to sub-agents)                   │   │
│  └──────────┬───────────────────────┬───────────────┘   │
│             │                       │                    │
│  ┌──────────┴──────┐    ┌──────────┴──────┐            │
│  │  Agent Pool     │    │  Tool Registry  │            │
│  │  ┌──────────┐   │    │  ┌──────────┐   │            │
│  │  │Architect │   │    │  │Calculator│   │            │
│  │  │Developer │   │    │  │FileReader│   │            │
│  │  │QA        │   │    │  │WebSearch │   │            │
│  │  │Docs      │   │    │  │CodeExec  │   │            │
│  │  │Ops       │   │    │  └──────────┘   │            │
│  │  └──────────┘   │    └─────────────────┘            │
│  └─────────────────┘                                    │
│             │                                            │
│  ┌──────────┴──────────────────────────────────────┐   │
│  │              Memory Layer                        │   │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐       │   │
│  │  │Buffer    │ │Summary   │ │Vector    │       │   │
│  │  │Memory    │ │Memory    │ │Store     │       │   │
│  │  └──────────┘ └──────────┘ └──────────┘       │   │
│  └─────────────────────────────────────────────────┘   │
│             │                                            │
│  ┌──────────┴──────────────────────────────────────┐   │
│  │              Chain Layer                         │   │
│  │  Prompt → LLM → Parser → Tool → Response        │   │
│  └─────────────────────────────────────────────────┘   │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## ৩. LangChain vs ZombieCoder তুলনা

### ৩.১ মৌলিক পার্থক্য

| বৈশিষ্ট্য | LangChain.js | ZombieCoder |
|-----------|-------------|-------------|
| **Agent Loop** | ✅ `AgentExecutor` | ❌ নেই |
| **Tool Calling** | ✅ `createToolCallingAgent` | ❌ নেই |
| **Memory** | ✅ `BufferMemory`, `SummaryMemory` | ❌ নেই |
| **Chain** | ✅ `LLMChain`, `RunnableSequence` | ❌ নেই |
| **Streaming** | ✅ Full streaming support | ❌ নেই |
| **Output Parsers** | ✅ Multiple parsers | ❌ নেই |
| **Callbacks** | ✅ Full callback system | ❌ নেই |
| **Providers** | ✅ 30+ providers | ❌ 2 providers |
| **Fallback** | ✅ Multi-level fallback | ⚠️ Basic try/catch |

### ৩.২ Agent Execution Pattern

**LangChain (সঠিক):**
```typescript
// Agent loop with tool execution
const agent = createToolCallingAgent({ llm, tools, prompt });
const executor = new AgentExecutor({ agent, tools });

const result = await executor.invoke({
  input: "What is the weather?"
});
// Agent নিজে decide করে কোন tool ব্যবহার করতে হবে
// Tool execute হয়, result LLM-কে যায়, পুনরায় decide হয়
```

**ZombieCoder (বর্তমান):**
```typescript
// শুধু prompt পাঠাও, response নাও
const result = await this.openCodeController.generateText({
  model: "some-model",
  prompt: "analyze this requirement: " + requirements,
});
// কোনো tool execute হয় না
// কোনো reasoning loop নেই
```

### ৩.৩ Tool System

**LangChain:**
```typescript
// Tool definition with schema
const calculator = tool(
  async ({ expression }) => {
    return `Result: ${eval(expression)}`;
  },
  {
    name: "calculator",
    description: "Calculate math expressions",
    schema: z.object({
      expression: z.string(),
    }),
  }
);

// Agent automatically calls tools
const agent = createToolCallingAgent({ llm, tools: [calculator] });
```

**ZombieCoder:**
```typescript
// কোনো tool system নেই
// শুধু LLM-কে prompt পাঠানো হয়
// LLM যদি tool use করতে চায়, সেটা process হয় না
```

---

## ৪. এজেন্ট সিস্টেম

### ৪.১ বর্তমান এজেন্ট (5টি)

| Agent | কাজ | Model | Status |
|-------|------|-------|--------|
| `SolutionArchitectAgent` | System design, ADR | nemotron-3-ultra-free | ⚠️ Prompt only |
| `DevelopmentEngineerAgent` | Code, bugs, refactor | north-mini-code-free | ⚠️ Prompt only |
| `QualityAssuranceAgent` | Testing, QA | big-pickle | ⚠️ Prompt only |
| `DocumentationAgent` | Docs, API docs | mimo-v2.5-free | ⚠️ Prompt only |
| `OperationsAgent` | Deploy, monitoring | nemotron-3-ultra-free | ⚠️ Prompt only |

### ৪.২ প্রতিটি Agent-এর কাঠামো

```typescript
// প্রতিটি agent-এর একই pattern
class SomeAgent {
  constructor() {
    this.openCodeController = new OpenCodeController();
    this.universalController = new UniversalLLMController();
  }

  private getSystemPrompt(): string {
    return `You are a...`;  // ভালো prompt
  }

  async someMethod(options) {
    try {
      return await this.openCodeController.generateText({...});
    } catch {
      return await this.universalController.generateText({...});
    }
  }
}
```

### ৪.৩ কেমন হওয়া উচিত

```typescript
// LangChain-inspired agent with tool execution
class ZombieAgent {
  private tools: Map<string, BaseTool>;
  private memory: ConversationMemory;
  private executor: AgentExecutor;

  async run(input: string): Promise<AgentResult> {
    // 1. Memory থেকে context নাও
    const context = this.memory.getHistory();

    // 2. Agent loop চালাও
    while (!done && iterations < maxIter) {
      // 3. LLM-কে decide করতে বলো
      const decision = await this.llm.decide({
        input,
        context,
        availableTools: this.tools,
      });

      // 4. Tool execute করো
      if (decision.toolCall) {
        const result = await this.executeTool(decision.toolCall);
        this.memory.addStep(decision, result);
      }

      // 5. Final answer হলে return করো
      if (decision.isFinal) {
        return { answer: decision.text, steps: this.memory.getSteps() };
      }
    }
  }
}
```

---

## ৫. টুল সিস্টেম

### ৫.১ প্রয়োজনীয় টুল (ZombieCoder-এর জন্য)

| Tool | কাজ | Priority |
|------|------|----------|
| `CalculatorTool` | Mathematical calculations | High |
| `FileReaderTool` | Read project files | High |
| `CodeExecutorTool` | Execute code snippets | High |
| `WebSearchTool` | Search documentation | Medium |
| `GitTool` | Git operations | Medium |
| `DatabaseTool` | DB queries | Medium |
| `APITesterTool` | HTTP requests | Low |

### ৫.২ Tool Implementation Pattern

```typescript
// LangChain-এর StructuredTool pattern
export abstract class BaseTool {
  abstract definition: ToolDefinition;
  abstract execute(input: string): Promise<string>;
}

// ZombieCoder tool
export class FileReaderTool extends BaseTool {
  definition = {
    name: "file_reader",
    description: "Read file contents",
    parameters: {
      path: { type: "string", description: "File path", required: true },
    },
  };

  async execute(input: string): Promise<string> {
    const fs = await import("fs/promises");
    return fs.readFile(input, "utf-8");
  }
}
```

---

## ৬. মেমরি সিস্টেম

### ৬.১ মেমরি প্রকারভেদ

| Type | কাজ | Use Case |
|------|------|----------|
| `BufferMemory` | সব message রাখে | Short conversation |
| `BufferWindowMemory` | Nটি message রাখে | Sliding window |
| `SummaryMemory` | Summary রাখে | Long conversation |
| `VectorStoreMemory` | Embedding স্টোর করে | RAG |

### ৬.২ বর্তমান অবস্থা

```typescript
// ZombieCoder-এ মেমরি নেই
// প্রতিটি request independent
// কোনো conversation context সংরক্ষিত হয় না
```

### ৬.৩ কেমন হওয়া উচিত

```typescript
// LangChain-inspired memory
const memory = new BufferMemory({ memoryKey: "chat_history" });

// Chain এর সাথে use
const chain = new ConversationChain({ llm, memory });

// Conversation history automatic ভাবে যুক্ত হয়
await chain.call({ input: "Hi, I'm Bob" });
await chain.call({ input: "What's my name?" }); // "Bob" বলবে
```

---

## ৭. চেইন সিস্টেম

### ৭.১ Chain প্রকারভেদ

| Chain | কাজ | Example |
|-------|------|---------|
| `LLMChain` | Prompt + LLM | Basic Q&A |
| `SequentialChain` | Multiple chains | Multi-step |
| `ConversationChain` | With memory | Chatbot |
| `RetrievalQA` | RAG | Knowledge base |

### ৭.২ Runnable Pattern (LangChain Core)

```typescript
// Pipe operator দিয়ে chain
const chain = prompt.pipe(llm).pipe(outputParser);

// Parallel execution
const parallelChain = RunnableParallel.from({
  joke: jokeChain,
  poem: poemChain,
});

// Branching
const branch = RunnableBranch.from([
  [isCode, codeChain],
  [isText, textChain],
  defaultChain,
]);
```

---

## ৮. API কন্ট্রোলার

### ৮.১ OpenCodeController

```typescript
// Vercel AI SDK ব্যবহার করে
import { createOpenAI } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";

const client = createOpenAI({
  baseURL: "https://opencode.ai/zen/v1",
  apiKey: process.env.OPENCODE_API_KEY,
});

// ⚠️ সমস্যা: client(model) syntax ভুল
// সঠিক: client.chat(model) বা অন্য কিছু
```

### ৮.২ UniversalLLMController

```typescript
// Ollama / local LLM
const client = createOpenAI({
  baseURL: "http://localhost:11434/v1",
  apiKey: "local-bypass",
});

// ⚠️ একই syntax সমস্যা
```

### ৮.৩ কেমন হওয়া উচিত

```typescript
// Unified LLM interface
class LLMRouter {
  private providers: Map<string, LLMProvider>;

  async generate(prompt: string, options: LLMOptions): Promise<string> {
    const provider = this.getProvider(options.preferred);
    try {
      return await provider.generate(prompt, options);
    } catch {
      // Fallback chain
      for (const fallback of this.fallbacks) {
        try {
          return await fallback.generate(prompt, options);
        } catch { continue; }
      }
      throw new Error("All providers failed");
    }
  }
}
```

---

## ৯. বর্তমান সমস্যা ও সমাধান

### ৯.১ সমস্যা তালিকা

| # | সমস্যা | গুরুত্ব | সমাধান |
|---|--------|---------|--------|
| 1 | API keys `.env`-এ exposed | 🔴 Critical | `.gitignore` + rotate keys |
| 2 | Agent logic নেই | 🔴 Critical | Tool execution loop যোগ করো |
| 3 | Memory নেই | 🟠 High | BufferMemory implement করো |
| 4 | Tool system নেই | 🟠 High | BaseTool class create করো |
| 5 | `client(model)` syntax ভুল | 🟠 High | Vercel AI SDK docs দেখো |
| 6 | Streaming নেই | 🟡 Medium | `streamText` use করো |
| 7 | Testing নেই | 🟡 Medium | Jest config + tests লেখো |
| 8 | `.gitignore` নেই | 🟡 Medium | তৈরি করো |
| 9 | `dev` script ভুল | 🟢 Low | `ts-node index.ts` করো |
| 10 | Name "LangChain" ভ্রান্তিকর | 🟢 Low | "ZombieCoderAgent" রাখো |

### ৯.২ অগ্রাধিকার ক্রম

```
P0 (তৎক্ষণাৎ করতে হবে):
  - .gitignore create করো
  - API keys rotate করো
  - Vercel AI SDK syntax fix করো

P1 (এই সপ্তাহে):
  - Tool system implement করো
  - Memory system add করো
  - Agent loop create করো

P2 (আগামী সপ্তাহে):
  - Streaming support
  - Testing setup
  - Documentation update

P3 (পরে):
  - Vector store integration
  - RAG support
  - Multi-agent communication
```

---

## ১০. ভবিষ্যৎ পরিকল্পনা

### ১০.১ Short-term (1-2 weeks)

- [ ] Tool system implement
- [ ] Memory system add
- [ ] Agent loop with tool execution
- [ ] Fix Vercel AI SDK integration
- [ ] Add proper error handling

### ১০.২ Medium-term (1 month)

- [ ] Streaming support
- [ ] Multi-agent supervisor
- [ ] Vector store (RAG)
- [ ] Callback/logging system
- [ ] Unit tests

### ১০.৩ Long-term (3 months)

- [ ] MCP (Model Context Protocol) integration
- [ ] Visual agent builder
- [ ] Agent marketplace
- [ ] Production monitoring
- [ ] Auto-scaling

---

## ফাইল কাঠামো

```
zlangchain/
├── zombiecoder/
│   ├── docs/
│   │   ├── DOCUMENTATION.md          # এই ফাইল
│   │   ├── EXTRACTION_GUIDE.md
│   │   ├── extraction_report.json
│   │   └── COMPARISON.html           # HTML comparison page
│   ├── src/
│   │   ├── agent/
│   │   │   ├── extracted/            # LangChain patterns
│   │   │   └── agent_patterns.ts     # ZombieCoder patterns
│   │   ├── tools/
│   │   │   ├── extracted/
│   │   │   └── tools_patterns.ts
│   │   ├── memory/
│   │   │   ├── extracted/
│   │   │   └── memory_patterns.ts
│   │   ├── chains/
│   │   │   ├── extracted/
│   │   │   └── chains_patterns.ts
│   │   └── controllers/
│   ├── examples/
│   ├── extract_langchain_code.py     # Regex extractor
│   └── README.md
├── src/                               # Original code
├── agent.config.ts
├── index.ts
└── package.json
```

---

**ডকুমেন্টেশন শেষ।**
**ZombieCoder Agent Workstation - v2.0.0**

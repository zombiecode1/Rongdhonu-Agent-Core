# ZombieCoder Agent Workstation — Memory & Parser System

## Memory System (`src/memory/`)

Three memory implementations for conversation history management.

### BufferMemory
Stores all messages in an array. Optional max limit (oldest are dropped).

```typescript
const mem = new BufferMemory(100); // Keep last 100 messages
mem.addHumanMessage("Hello");
mem.addAIMessage("Hi there!");
console.log(mem.getHistoryAsString());
// Human: Hello
// AI: Hi there!

console.log(mem.getMessages());
// [{ role: "human", content: "Hello", timestamp: ... }, ...]
```

| Method | Returns | Description |
|--------|---------|-------------|
| `addMessage(role, content)` | `void` | Add a message with role (system/human/ai) |
| `addHumanMessage(content)` | `void` | Convenience for human messages |
| `addAIMessage(content)` | `void` | Convenience for AI messages |
| `getMessages()` | `MemoryMessage[]` | All stored messages |
| `getHistoryAsString()` | `string` | Formatted conversation |
| `clear()` | `void` | Reset memory |
| `getCount()` | `number` | Number of stored messages |

### BufferWindowMemory
Extends BufferMemory with a sliding window (keeps last N messages).

```typescript
const window = new BufferWindowMemory(10); // Keep last 10
```

### SummaryMemory
Hybrid approach: keeps a summary of old context + recent messages.

```typescript
const summary = new SummaryMemory(10);
summary.addMessage("human", "My name is Sahon");
summary.addMessage("ai", "Hello Sahon!");
summary.updateSummary("User's name is Sahon. AI greeted them.");
console.log(summary.getContext());
// Summary: User's name is Sahon. AI greeted them.
//
// Recent:
// human: My name is Sahon
// ai: Hello Sahon!
```

### Memory Data Structure
```typescript
interface MemoryMessage {
  role: "system" | "human" | "ai";
  content: string;
  timestamp: number;
}
```

---

## Parser System (`src/parsers/`)

Five output parsers that transform LLM raw output into structured data.

### Common Interface
```typescript
interface ParseResult<T> {
  output: T;       // Parsed structured output
  raw: string;     // Original raw text
}

abstract class BaseOutputParser<T> {
  abstract parse(text: string): Promise<ParseResult<T>>;
  abstract getFormatInstructions(): string;
}
```

### StringOutputParser
Trims whitespace. Returns raw text as-is.

```typescript
const parser = new StringOutputParser();
const result = await parser.parse("  hello world  ");
// result.output === "hello world"
```

### JsonOutputParser
Extracts JSON from text, handling markdown code blocks and partial matches.

```typescript
const parser = new JsonOutputParser();
const result = await parser.parse('```json\n{"name": "test"}\n```');
// result.output === { name: "test" }
```

### CommaSeparatedListParser
Splits comma-separated values into an array.

```typescript
const parser = new CommaSeparatedListParser();
const result = await parser.parse("apple, banana, cherry");
// result.output === ["apple", "banana", "cherry"]
```

### BooleanOutputParser
Detects boolean values from natural language.

```typescript
const parser = new BooleanOutputParser();
await parser.parse("true")   // { output: true }
await parser.parse("yes")    // { output: true }
await parser.parse("false")  // { output: false }
await parser.parse("no")     // { output: false }
```

### NumberOutputParser
Extracts the first number from text.

```typescript
const parser = new NumberOutputParser();
const result = await parser.parse("The answer is 42.5");
// result.output === 42.5
```

---

## API Usage

### Memory Endpoint
```bash
curl -X POST http://localhost:15600/api/memory \
  -H "Content-Type: application/json" \
  -d '{"action":"add","human":"Hello","ai":"Hi"}'
```

### Parser Endpoint
```bash
curl -X POST http://localhost:15600/api/parsers \
  -H "Content-Type: application/json" \
  -d '{"parser":"json","text":"{\"key\":\"value\"}"}'
```

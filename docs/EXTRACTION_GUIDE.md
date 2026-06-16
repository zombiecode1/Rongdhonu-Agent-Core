# Extraction Guide
## LangChain.js থেকে ZombieCoder-এ কোড এক্সট্রাক্শন প্রক্রিয়া

### এক্সট্রাক্টর স্ক্রিপ্ট চালানো

```bash
cd /home/sahon/Desktop/zlangchain/zombiecoder
python3 extract_langchain_code.py
```

### আউটপুট কাঠামো

```
zombiecoder/src/
├── agent/
│   ├── extracted/           # LangChain-এর agent patterns
│   │   ├── extract_1.ts     # AgentExecutor pattern
│   │   ├── extract_2.ts     # ToolCallingAgent
│   │   └── ...
│   ├── agent_reference.ts   # সব agent pattern একসাথে
│   └── agent_patterns.ts    # ZombieCoder agent implementation
├── tools/
│   ├── extracted/           # Tool patterns
│   ├── tools_reference.ts
│   └── tools_patterns.ts
├── memory/
│   ├── extracted/           # Memory patterns
│   ├── memory_reference.ts
│   └── memory_patterns.ts
├── chains/
│   ├── extracted/           # Chain patterns
│   ├── chains_reference.ts
│   └── chains_patterns.ts
└── prompts/
    ├── extracted/           # Prompt patterns
    └── prompts_reference.ts
```

### রেজাল্ট বোঝা

প্রতিটি extraction একটি JSON report generate করে:

```json
{
  "extraction_summary": {
    "total_patterns_found": 120,
    "categories_scanned": 6,
    "avg_relevance": 0.73
  },
  "categories": {
    "agent": [
      {
        "file": "libs/langchain-classic/src/agents/tool_calling/index.ts",
        "lines": "1-138",
        "relevance": 0.85
      }
    ]
  },
  "recommendations": [
    "Add tool execution loop to agent",
    "Implement memory persistence",
    ...
  ]
}
```

### Relevance Score

- **0.8-1.0**: অত্যন্ত প্রাসঙ্গিক (এটা সরাসরি ব্যবহার করা যায়)
- **0.5-0.8**: মাঝারি প্রাসঙ্গিক (কিছুটা adaptation লাগবে)
- **0.3-0.5**: কম প্রাসঙ্গিক (শুধু reference হিসেবে)
- **0.0-0.3**: অপ্রাসঙ্গিক (skip করা যায়)

### ম্যানুয়াল এক্সট্রাক্শন

যদি specific pattern খুঁজে পেতে চান:

```bash
# Agent patterns খুঁজে বের করুন
grep -rn "createToolCallingAgent\|AgentExecutor" \
  /home/sahon/Desktop/langchainjs-main/libs/langchain-classic/src/agents/

# Tool patterns খুঁজে বের করুন
grep -rn "class.*extends Tool\|StructuredTool" \
  /home/sahon/Desktop/langchainjs-main/libs/langchain-core/src/tools/

# Memory patterns খুঁজে বের করুন
grep -rn "class.*Memory\|BufferMemory" \
  /home/sahon/Desktop/langchainjs-main/libs/langchain-classic/src/memory/
```

#!/usr/bin/env python3
"""
ZombieCoder Code Extractor
LangChain.js থেকে প্রয়োজনীয় কোড প্যাটার্ন এক্সট্র্যাক্ট করে
zombiecoder ফোল্ডারে organize করে।
"""

import re
import os
import json
from pathlib import Path
from dataclasses import dataclass, field
from typing import Optional

# ============================================================
# Configuration
# ============================================================

LANGCHAIN_ROOT = Path("/home/sahon/Desktop/langchainjs-main")
ZOMBIECODER_ROOT = Path("/home/sahon/Desktop/zlangchain/zombiecoder")

EXTRACTION_PATTERNS = {
    "agent": {
        "patterns": [
            r"create(?:ToolCalling|OpenAITools|OpenAIFunctions)?Agent\s*\(",
            r"AgentExecutor\s*\.",
            r"class\s+\w+Agent\s+",
            r"AgentRunnableSequence",
        ],
        "keywords": [
            "agent_scratchpad", "intermediateSteps", "AgentAction",
            "AgentFinish", "AgentStep", "plan", "bindTools",
        ],
        "source_dirs": [
            "libs/langchain-classic/src/agents",
            "libs/langchain/src/agents",
            "examples/src/multi-agent",
            "examples/src/createAgent",
        ],
    },
    "tools": {
        "patterns": [
            r"tool\s*\(",
            r"class\s+\w+\s+extends\s+(?:StructuredTool|Tool)\b",
            r"Tool\s*\{",
            r"bindTools\s*\(",
        ],
        "keywords": [
            "StructuredTool", "ToolInterface", "tool", "ToolDefinition",
            "returnDirect", "toolInput", "toolCallId",
        ],
        "source_dirs": [
            "libs/langchain-classic/src/tools",
            "libs/langchain/src/tools",
            "libs/langchain-core/src/tools",
        ],
    },
    "memory": {
        "patterns": [
            r"class\s+\w+Memory\s+",
            r"BufferMemory",
            r"ConversationBufferMemory",
            r"ChatMessageHistory",
            r"MemorySaver",
        ],
        "keywords": [
            "memoryKey", "chatHistory", "loadMemoryVariables",
            "saveContext", "BufferMemory", "BufferWindowMemory",
            "ConversationSummaryMemory",
        ],
        "source_dirs": [
            "libs/langchain-classic/src/memory",
            "examples/src/langchain-classic/memory",
        ],
    },
    "chains": {
        "patterns": [
            r"class\s+\w+Chain\s+extends\s+BaseChain",
            r"LLMChain",
            r"SequentialChain",
            r"ConversationChain",
            r"\.pipe\s*\(",
        ],
        "keywords": [
            "BaseChain", "LLMChain", "ChainValues", "invoke",
            "call", "_call", "pipe", "RunnableSequence",
        ],
        "source_dirs": [
            "libs/langchain-classic/src/chains",
            "libs/langchain-core/src/runnables",
        ],
    },
    "prompts": {
        "patterns": [
            r"ChatPromptTemplate",
            r"PromptTemplate",
            r"MessagesPlaceholder",
            r"FewShotPromptTemplate",
        ],
        "keywords": [
            "ChatPromptTemplate", "PromptTemplate", "fromTemplate",
            "fromMessages", "MessagesPlaceholder", "inputVariables",
        ],
        "source_dirs": [
            "libs/langchain-core/src/prompts",
            "libs/langchain-classic/src/prompts",
        ],
    },
    "output_parsers": {
        "patterns": [
            r"StringOutputParser",
            r"JsonOutputParser",
            r"StructuredOutputParser",
            r"CommaSeparatedListOutputParser",
        ],
        "keywords": [
            "BaseOutputParser", "parse", "parseResult",
            "StringOutputParser", "JsonOutputParser",
        ],
        "source_dirs": [
            "libs/langchain-core/src/output_parsers",
        ],
    },
}


@dataclass
class ExtractionResult:
    """এক্সট্র্যাকশন রেজাল্ট"""
    category: str
    file_path: str
    line_start: int
    line_end: int
    content: str
    description: str = ""
    relevance_score: float = 0.0


@dataclass
class ExtractionReport:
    """সম্পূর্ণ এক্সট্র্যাকশন রিপোর্ট"""
    results: list = field(default_factory=list)
    summary: dict = field(default_factory=dict)
    recommendations: list = field(default_factory=list)


def calculate_relevance(content: str, category: str) -> float:
    """কন্টেন্টের প্রাসঙ্গিকতা স্কোর গণনা"""
    score = 0.0
    pattern_info = EXTRACTION_PATTERNS.get(category, {})
    keywords = pattern_info.get("keywords", [])

    for keyword in keywords:
        if keyword in content:
            score += 0.1

    # Bonus for comprehensive implementations
    if len(content) > 500:
        score += 0.2
    if "class " in content and "extends" in content:
        score += 0.15
    if "async " in content:
        score += 0.1
    if "export " in content:
        score += 0.1

    return min(score, 1.0)


def extract_code_blocks(filepath: Path, category: str) -> list:
    """একটি ফাইল থেকে কোড ব্লক এক্সট্র্যাক্ট করে"""
    results = []
    try:
        content = filepath.read_text(encoding="utf-8")
        lines = content.split("\n")
    except (UnicodeDecodeError, PermissionError):
        return results

    pattern_info = EXTRACTION_PATTERNS.get(category, {})
    regex_patterns = pattern_info.get("patterns", [])

    combined_pattern = "|".join(regex_patterns)

    for i, line in enumerate(lines):
        if re.search(combined_pattern, line):
            start = max(0, i - 5)
            end = min(len(lines), i + 30)
            block_content = "\n".join(lines[start:end])
            relevance = calculate_relevance(block_content, category)

            if relevance > 0.15:
                results.append(ExtractionResult(
                    category=category,
                    file_path=str(filepath),
                    line_start=start + 1,
                    line_end=end,
                    content=block_content,
                    relevance_score=relevance,
                ))

    return results


def scan_langchain_sources(category: str) -> list:
    """LangChain সোর্স ডিরেক্টরি স্ক্যান করে"""
    results = []
    pattern_info = EXTRACTION_PATTERNS.get(category, {})
    source_dirs = pattern_info.get("source_dirs", [])

    for src_dir in source_dirs:
        full_path = LANGCHAIN_ROOT / src_dir
        if not full_path.exists():
            continue

        for ts_file in full_path.rglob("*.ts"):
            if "test" in ts_file.name.lower():
                continue
            if "node_modules" in str(ts_file):
                continue

            file_results = extract_code_blocks(ts_file, category)
            results.extend(file_results)

    # Sort by relevance
    results.sort(key=lambda x: x.relevance_score, reverse=True)
    return results[:20]  # Top 20 results


def organize_results(results: list, category: str):
    """রেজাল্টকে zombiecoder ফোল্ডারে organize করে"""
    output_dir = ZOMBIECODER_ROOT / "src" / category
    output_dir.mkdir(parents=True, exist_ok=True)

    extracted_dir = output_dir / "extracted"
    extracted_dir.mkdir(exist_ok=True)

    # Save individual extractions
    for i, result in enumerate(results[:10]):
        filename = f"extract_{i+1}.ts"
        filepath = extracted_dir / filename

        header = f"""/**
 * Category: {category}
 * Source: {result.file_path}
 * Lines: {result.line_start}-{result.line_end}
 * Relevance: {result.relevance_score:.2f}
 *
 * Extracted from LangChain.js for ZombieCoder Agent Workstation
 */
"""
        filepath.write_text(header + result.content, encoding="utf-8")

    # Save combined reference
    combined_path = output_dir / f"{category}_reference.ts"
    combined_content = f"""/**
 * {category.upper()} Reference - LangChain.js Patterns
 * Extracted for ZombieCoder Agent Workstation
 * Total patterns found: {len(results)}
 */

"""
    for i, result in enumerate(results):
        combined_content += f"""
// ============================================================
// Pattern {i+1} - Relevance: {result.relevance_score:.2f}
// Source: {result.file_path}:{result.line_start}
// ============================================================
{result.content}

"""

    combined_path.write_text(combined_content, encoding="utf-8")


def generate_zombiecoder_pattern(category: str, langchain_results: list):
    """LangChain pattern থেকে ZombieCoder pattern তৈরি করে"""
    output_dir = ZOMBIECODER_ROOT / "src" / category
    output_dir.mkdir(parents=True, exist_ok=True)

    templates = {
        "agent": """/**
 * ZombieCoder Agent Base
 * Inspired by LangChain's AgentExecutor pattern
 * Adapted for OpenCode + UniversalLLM dual-controller architecture
 */

import { OpenCodeController } from "../controllers/OpenCodeController";
import { UniversalLLMController } from "../controllers/UniversalLLMController";
import { ZombieCoderConfig } from "../../agent.config";

export interface AgentStep {
  action: string;
  input: string;
  output: string;
  timestamp: number;
}

export interface AgentConfig {
  name: string;
  systemPrompt: string;
  maxIterations?: number;
  tools?: AgentTool[];
}

export interface AgentTool {
  name: string;
  description: string;
  execute: (input: string) => Promise<string>;
}

export class ZombieAgent {
  private openCodeController: OpenCodeController;
  private universalController: UniversalLLMController;
  private steps: AgentStep[] = [];
  private config: AgentConfig;

  constructor(config: AgentConfig) {
    this.config = config;
    this.openCodeController = new OpenCodeController();
    this.universalController = new UniversalLLMController();
  }

  async run(input: string): Promise<{ output: string; steps: AgentStep[] }> {
    this.steps = [];
    const maxIter = this.config.maxIterations || 10;

    for (let i = 0; i < maxIter; i++) {
      const context = this.buildContext(input);
      const response = await this.callLLM(context);

      if (this.isFinalAnswer(response)) {
        return { output: response, steps: this.steps };
      }

      const toolResult = await this.executeTool(response);
      this.steps.push({
        action: response,
        input: input,
        output: toolResult,
        timestamp: Date.now(),
      });
    }

    return { output: "Max iterations reached", steps: this.steps };
  }

  private buildContext(input: string): string {
    const stepHistory = this.steps
      .map(s => `Action: ${s.action}\\nResult: ${s.output}`)
      .join("\\n");
    return `${this.config.systemPrompt}\\n\\nInput: ${input}\\n\\nSteps so far:\\n${stepHistory}`;
  }

  private async callLLM(prompt: string): Promise<string> {
    try {
      return await this.openCodeController.generateText({
        model: ZombieCoderConfig.inference.opencode.models.general_agent,
        prompt,
      });
    } catch {
      return await this.universalController.generateText({ prompt });
    }
  }

  private isFinalAnswer(response: string): boolean {
    return response.includes("FINAL_ANSWER:") || !response.includes("TOOL:");
  }

  private async executeTool(response: string): Promise<string> {
    const toolMatch = response.match(/TOOL:\\s*(\\w+):(.+)/);
    if (!toolMatch) return response;

    const [, toolName, toolInput] = toolMatch;
    const tool = this.config.tools?.find(t => t.name === toolName);
    if (!tool) return `Tool ${toolName} not found`;

    return tool.execute(toolInput.trim());
  }
}
""",
        "tools": """/**
 * ZombieCoder Tool System
 * Inspired by LangChain's StructuredTool pattern
 */

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, {
    type: string;
    description: string;
    required?: boolean;
  }>;
}

export abstract class BaseTool {
  abstract definition: ToolDefinition;
  abstract execute(input: string): Promise<string>;

  toJSON(): ToolDefinition {
    return this.definition;
  }
}

export class CalculatorTool extends BaseTool {
  definition: ToolDefinition = {
    name: "calculator",
    description: "Perform mathematical calculations",
    parameters: {
      expression: { type: "string", description: "Math expression", required: true },
    },
  };

  async execute(input: string): Promise<string> {
    try {
      const result = Function("return " + input)();
      return `Result: ${result}`;
    } catch {
      return "Error: Invalid expression";
    }
  }
}

export class FileReaderTool extends BaseTool {
  definition: ToolDefinition = {
    name: "file_reader",
    description: "Read file contents",
    parameters: {
      path: { type: "string", description: "File path", required: true },
    },
  };

  async execute(input: string): Promise<string> {
    const fs = await import("fs/promises");
    try {
      const content = await fs.readFile(input, "utf-8");
      return content.substring(0, 2000);
    } catch {
      return `Error: Could not read file ${input}`;
    }
  }
}

export class WebSearchTool extends BaseTool {
  definition: ToolDefinition = {
    name: "web_search",
    description: "Search the web",
    parameters: {
      query: { type: "string", description: "Search query", required: true },
    },
  };

  async execute(input: string): Promise<string> {
    return `Search results for: ${input} (stub - integrate with Tavily/SerpAPI)`;
  }
}
""",
        "memory": """/**
 * ZombieCoder Memory System
 * Inspired by LangChain's BufferMemory pattern
 */

export interface MemoryMessage {
  role: "human" | "ai" | "system";
  content: string;
  timestamp: number;
}

export interface MemoryConfig {
  maxTokens?: number;
  maxMessages?: number;
  memoryKey?: string;
}

export class ConversationMemory {
  private messages: MemoryMessage[] = [];
  private config: MemoryConfig;

  constructor(config: MemoryConfig = {}) {
    this.config = {
      maxTokens: config.maxTokens || 4000,
      maxMessages: config.maxMessages || 50,
      memoryKey: config.memoryKey || "chat_history",
    };
  }

  addMessage(role: "human" | "ai" | "system", content: string): void {
    this.messages.push({ role, content, timestamp: Date.now() });
    this.trimMessages();
  }

  getMessages(): MemoryMessage[] {
    return [...this.messages];
  }

  getHistoryAsString(): string {
    return this.messages
      .map(m => `${m.role === "human" ? "Human" : "AI"}: ${m.content}`)
      .join("\\n");
  }

  clear(): void {
    this.messages = [];
  }

  private trimMessages(): void {
    while (this.messages.length > (this.config.maxMessages || 50)) {
      this.messages.shift();
    }
  }
}

export class SummaryMemory {
  private summary: string = "";
  private recentMessages: MemoryMessage[] = [];
  private maxRecent: number;

  constructor(maxRecent: number = 10) {
    this.maxRecent = maxRecent;
  }

  addMessage(role: "human" | "ai" | "system", content: string): void {
    this.recentMessages.push({ role, content, timestamp: Date.now() });
    if (this.recentMessages.length > this.maxRecent) {
      this.recentMessages.shift();
    }
  }

  getSummary(): string {
    return this.summary;
  }

  updateSummary(newSummary: string): void {
    this.summary = newSummary;
  }

  getContext(): string {
    const recent = this.recentMessages
      .map(m => `${m.role}: ${m.content}`)
      .join("\\n");
    return this.summary ? `Summary: ${this.summary}\\n\\nRecent:\\n${recent}` : recent;
  }
}
""",
        "chains": """/**
 * ZombieCoder Chain System
 * Inspired by LangChain's LLMChain and RunnableSequence patterns
 */

export type ChainInput = Record<string, unknown>;

export interface ChainStep {
  name: string;
  execute: (input: ChainInput) => Promise<ChainInput>;
}

export class SimpleChain {
  private steps: ChainStep[] = [];

  pipe(step: ChainStep): SimpleChain {
    this.steps.push(step);
    return this;
  }

  async invoke(input: ChainInput): Promise<ChainInput> {
    let current = { ...input };
    for (const step of this.steps) {
      current = await step.execute(current);
    }
    return current;
  }
}

export class PromptChain {
  private template: string;
  private variables: string[];

  constructor(template: string) {
    this.template = template;
    this.variables = (template.match(/\\{(\\w+)\\}/g) || [])
      .map(v => v.slice(1, -1));
  }

  format(values: Record<string, string>): string {
    let result = this.template;
    for (const [key, value] of Object.entries(values)) {
      result = result.replace(new RegExp(`\\\\{${key}\\\\}`, "g"), value);
    }
    return result;
  }

  getInputVariables(): string[] {
    return this.variables;
  }
}
""",
    }

    template = templates.get(category, f"// {category} patterns - coming soon")
    output_path = output_dir / f"{category}_patterns.ts"
    output_path.write_text(template, encoding="utf-8")


def generate_report(report: ExtractionReport):
    """রিপোর্ট JSON ফাইল হিসেবে সেভ করে"""
    report_dir = ZOMBIECODER_ROOT / "docs"
    report_dir.mkdir(parents=True, exist_ok=True)

    report_data = {
        "extraction_summary": report.summary,
        "recommendations": report.recommendations,
        "categories": {},
    }

    for result in report.results:
        cat = result.category
        if cat not in report_data["categories"]:
            report_data["categories"][cat] = []
        report_data["categories"][cat].append({
            "file": result.file_path,
            "lines": f"{result.line_start}-{result.line_end}",
            "relevance": result.relevance_score,
        })

    report_path = report_dir / "extraction_report.json"
    report_path.write_text(
        json.dumps(report_data, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def main():
    print("=" * 60)
    print("  ZombieCoder LangChain Code Extractor")
    print("=" * 60)

    report = ExtractionReport()

    categories = ["agent", "tools", "memory", "chains", "prompts", "output_parsers"]

    for category in categories:
        print(f"\n[*] Scanning: {category}")
        results = scan_langchain_sources(category)
        print(f"    Found {len(results)} relevant patterns")

        if results:
            organize_results(results, category)
            generate_zombiecoder_pattern(category, results)
            report.results.extend(results)

    # Generate summary
    report.summary = {
        "total_patterns_found": len(report.results),
        "categories_scanned": len(categories),
        "avg_relevance": (
            sum(r.relevance_score for r in report.results) / len(report.results)
            if report.results else 0
        ),
    }

    report.recommendations = [
        "Add tool execution loop to agent (currently missing)",
        "Implement memory persistence (currently in-memory only)",
        "Add streaming support to all agent methods",
        "Create proper error handling chain with retries",
        "Add vector store integration for RAG support",
        "Implement proper output parsers",
        "Add callback/logging system",
    ]

    generate_report(report)

    print(f"\n{'=' * 60}")
    print(f"  Extraction Complete!")
    print(f"  Total patterns: {report.summary['total_patterns_found']}")
    print(f"  Avg relevance: {report.summary['avg_relevance']:.2f}")
    print(f"  Output: {ZOMBIECODER_ROOT}")
    print(f"{'=' * 60}")


if __name__ == "__main__":
    main()

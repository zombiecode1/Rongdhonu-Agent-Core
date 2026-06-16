/**
 * Agent Executor
 * কাজ: LLM decide → Tool execute → Repeat until done
 */

import { ToolRegistry, ToolCall } from "../tools/tool-registry";
import type { LLMProvider } from "../llm-interface/provider";

export interface AgentStep {
  action: string;
  toolCall?: ToolCall;
  result?: string;
  thought?: string;
  timestamp: number;
}

export interface AgentConfig {
  name: string;
  systemPrompt: string;
  tools: ToolRegistry;
  maxIterations?: number;
}

export class AgentExecutor {
  private config: AgentConfig;
  private steps: AgentStep[] = [];
  private aborted = false;

  constructor(config: AgentConfig) {
    this.config = { maxIterations: 10, ...config };
  }

  async run(provider: LLMProvider, input: string): Promise<{
    output: string;
    steps: AgentStep[];
  }> {
    this.steps = [];
    this.aborted = false;

    for (let i = 0; i < (this.config.maxIterations ?? 10); i++) {
      if (this.aborted) break;

      const context = this.buildContext(input);
      const response = await provider.generate(context);
      const parsed = this.parseResponse(response.text);

      if (parsed.isFinalAnswer) {
        return { output: parsed.finalText ?? response.text, steps: this.steps };
      }

      if (parsed.toolCall) {
        const result = await this.config.tools.execute(parsed.toolCall);
        this.steps.push({
          action: parsed.toolCall.name,
          toolCall: parsed.toolCall,
          result: result.output.substring(0, 500),
          thought: parsed.thought,
          timestamp: Date.now(),
        });
      }
    }

    return { output: "Max iterations reached", steps: this.steps };
  }

  abort(): void { this.aborted = true; }

  private buildContext(input: string): string {
    const parts: string[] = [];
    parts.push(this.config.systemPrompt);

    const tools = this.config.tools.formatToolsForPrompt();
    if (tools) parts.push(`\nAvailable tools:\n${tools}`);

    parts.push(`
To use a tool, respond EXACTLY:
TOOL: <tool_name>
ARGS: {"param": "value"}
THOUGHT: <reasoning>

For final answer:
FINAL_ANSWER: <answer>
`);

    if (this.steps.length > 0) {
      const history = this.steps.map((s) =>
        `Action: ${s.action}\nResult: ${s.result ?? "no result"}`
      ).join("\n\n");
      parts.push(`\nPrevious steps:\n${history}`);
    }

    parts.push(`\nUser: ${input}`);
    return parts.join("\n");
  }

  private parseResponse(response: string): {
    isFinalAnswer: boolean;
    finalText?: string;
    toolCall?: ToolCall;
    thought?: string;
  } {
    if (response.includes("FINAL_ANSWER:")) {
      const match = response.match(/FINAL_ANSWER:\s*([\s\S]*)/);
      return { isFinalAnswer: true, finalText: match?.[1]?.trim() ?? response };
    }

    const toolMatch = response.match(/TOOL:\s*(\w+)\s*\n/);
    const argsMatch = response.match(/ARGS:\s*(\{[\s\S]*?\})\s*\n/);
    const thoughtMatch = response.match(/THOUGHT:\s*(.*)/);

    if (toolMatch) {
      let args: Record<string, unknown> = {};
      if (argsMatch) try { args = JSON.parse(argsMatch[1]); } catch { /* skip */ }
      return {
        isFinalAnswer: false,
        toolCall: { id: crypto.randomUUID(), name: toolMatch[1], arguments: args },
        thought: thoughtMatch?.[1],
      };
    }

    return { isFinalAnswer: false };
  }

  getSteps(): AgentStep[] { return [...this.steps]; }
  getName(): string { return this.config.name; }
}

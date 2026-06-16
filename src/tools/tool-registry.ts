/**
 * Tool Registry
 * কাজ: সব tools কে register, manage ও execute করা
 */

import { BaseTool } from "./tool-base";
import type { ToolResult, ToolDefinition } from "./tool-base";

export type { ToolResult, ToolDefinition };

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export class ToolRegistry {
  private tools: Map<string, BaseTool> = new Map();

  register(tool: BaseTool): void {
    this.tools.set(tool.name, tool);
  }

  registerMany(tools: BaseTool[]): void {
    for (const tool of tools) this.register(tool);
  }

  get(name: string): BaseTool | undefined { return this.tools.get(name); }
  has(name: string): boolean { return this.tools.has(name); }
  list(): BaseTool[] { return Array.from(this.tools.values()); }

  listDefinitions() {
    return this.list().map((t) => t.definition);
  }

  async execute(toolCall: ToolCall): Promise<ToolResult> {
    const tool = this.tools.get(toolCall.name);
    if (!tool) {
      return {
        success: false,
        output: "",
        error: `Tool "${toolCall.name}" not found. Available: ${this.list().map((t) => t.name).join(", ")}`,
      };
    }
    try {
      return await tool.execute(toolCall.arguments);
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }

  formatToolsForPrompt(): string {
    return this.list().map((t) => t.formatForLLM()).join("\n\n");
  }
}

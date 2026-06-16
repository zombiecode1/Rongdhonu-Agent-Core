/**
 * Tool Base Interface
 * কাজ: সব tool এর জন্য একটি common interface
 */

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, {
    type: string;
    description: string;
    required?: boolean;
    default?: unknown;
  }>;
  returnDirect?: boolean;
}

export interface ToolResult {
  success: boolean;
  output: string;
  error?: string;
}

export abstract class BaseTool {
  abstract readonly definition: ToolDefinition;
  abstract execute(input: Record<string, unknown>): Promise<ToolResult>;

  get name(): string { return this.definition.name; }
  get description(): string { return this.definition.description; }

  formatForLLM(): string {
    const params = Object.entries(this.definition.parameters)
      .map(([k, v]) => `  - ${k}: ${v.description} [${v.type}]${v.required ? " (required)" : ""}`)
      .join("\n");
    return `Tool: ${this.name}\nDescription: ${this.description}\nParameters:\n${params}`;
  }
}

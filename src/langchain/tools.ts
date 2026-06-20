/**
 * ZombieCoder — Tool Interfaces
 *
 * langchain-core tools pattern অনুসারে তৈরি।
 * Tool হলো agent এর জন্য external functionality।
 *
 * Tool Types:
 * - BaseTool → all tools inherit this
 * - StructuredTool → with parameter schema
 * - DynamicTool → runtime-created tools
 */

// ============================================================
// Tool Definition
// ============================================================
export interface ToolDefinition {
  /** Tool এর নাম */
  name: string;
  /** Tool description (agent কে বোঝায় এটা কী করে) */
  description: string;
  /** Input parameters schema */
  parameters: Record<string, {
    type: string;
    description: string;
    required?: boolean;
    default?: unknown;
  }>;
}

// ============================================================
// Tool Result
// ============================================================
export interface ToolResult {
  /** Operation success কিনা */
  success: boolean;
  /** Output content */
  output: string;
  /** Error message (if failed) */
  error?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

// ============================================================
// Tool Interface
// ============================================================
export interface ITool {
  /** Tool definition */
  readonly definition: ToolDefinition;

  /**
   * Tool execute করো
   * @param args - Input parameters
   * @returns Tool result
   */
  execute(args: Record<string, unknown>): Promise<ToolResult>;
}

// ============================================================
// Tool Registry Interface
// ============================================================
export interface IToolRegistry {
  /**
   * Tool register করো
   */
  register(tool: ITool): void;

  /**
   * Tool get করো
   */
  get(name: string): ITool | undefined;

  /**
   * সব tools list করো
   */
  list(): ITool[];

  /**
   * সব tool definitions list করো
   */
  listDefinitions(): ToolDefinition[];

  /**
   * Tool exists কিনা check করো
   */
  has(name: string): boolean;
}

// ============================================================
// MCP Tool Interface (Model Context Protocol)
// ============================================================
export interface MCPTool extends ITool {
  /** MCP server name */
  serverName: string;
  /** MCP tool type */
  mcpType: "function" | "resource" | "prompt";
}

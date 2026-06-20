/**
 * ZombieCoder — Agent Interfaces
 *
 * langchain-core agents.ts pattern অনুসারে তৈরি।
 * Agent হলো একটি autonomous entity যেটি tools ব্যবহার করে tasks সমাধান করে।
 *
 * Core Concepts:
 * - AgentAction → কোন tool call করতে হবে
 * - AgentFinish → agent কাজ শেষ করেছে
 * - AgentStep → একটি complete action + observation cycle
 *
 * Flow:
 *   AgentExecutor → Agent → Tool → Observation → Agent → ... → AgentFinish
 */

// ============================================================
// Agent Action — একটি tool call
// ============================================================
export interface AgentAction {
  /** Tool এর নাম */
  tool: string;
  /** Tool input parameters */
  toolInput: Record<string, unknown>;
  /** Agent এর reasoning (কেন এই tool call করছে) */
  log: string;
  /** Unique ID for this action */
  id?: string;
}

// ============================================================
// Agent Finish — agent কাজ শেষ করেছে
// ============================================================
export interface AgentFinish {
  /** Agent এর চূড়ান্ত output */
  returnValues: Record<string, unknown>;
  /** Agent এর reasoning log */
  log: string;
}

// ============================================================
// Agent Step — একটি complete action + observation cycle
// ============================================================
export interface AgentStep {
  /** Agent action */
  action: AgentAction;
  /** Tool output (observation) */
  observation: string;
  /** Step number in the execution */
  step: number;
  /** Duration in ms */
  durationMs?: number;
}

// ============================================================
// Agent Input — agent কে কী দেওয়া হয়
// ============================================================
export interface AgentInput {
  /** Human input (question/instruction) */
  input: string;
  /** Conversation history (optional) */
  history?: Array<{ role: "human" | "ai"; content: string }>;
  /** Additional context */
  context?: Record<string, unknown>;
}

// ============================================================
// Agent Output — agent কী return করে
// ============================================================
export interface AgentOutput {
  /** Agent এর চূড়ান্ত output */
  output: string;
  /** সব steps (action + observation pairs) */
  steps: AgentStep[];
  /** Total execution time in ms */
  durationMs: number;
  /** Which agent handled this */
  agentName: string;
  /** Whether fallback was used */
  isFallback?: boolean;
}

// ============================================================
// Agent Definition — agent এর configuration
// ============================================================
export interface AgentDefinition {
  /** Agent এর নাম */
  name: string;
  /** System prompt (agent কে কী করতে হবে) */
  systemPrompt: string;
  /** Agent description */
  description: string;
  /** Available tools */
  tools: string[];
  /** Max iterations (infinite loop prevention) */
  maxIterations: number;
  /** Model to use (optional) */
  model?: string;
  /** Temperature */
  temperature?: number;
  /** Metadata (for identity verification) */
  metadata?: Record<string, unknown>;
}

// ============================================================
// Agent Interface — প্রতিটি agent implement করবে
// ============================================================
export interface Agent {
  /** Agent definition */
  readonly definition: AgentDefinition;

  /**
   * Agent কে input দিয়ে call করো
   * @param input - Human input
   * @param llm - Language model to use
   * @returns Agent output with steps
   */
  run(input: string, llm: any): Promise<AgentOutput>;
}

// ============================================================
// Agent Executor Interface — agent execute করে
// ============================================================
export interface IAgentExecutor {
  /**
   * Agent কে execute করো
   * @param llm - Language model
   * @param input - Human input
   * @returns Agent output
   */
  run(llm: any, input: string): Promise<AgentOutput>;

  /**
   * Agent definition দাও
   */
  getDefinition(): AgentDefinition;
}

// ============================================================
// Supervisor Interface — multiple agents orchestrate করে
// ============================================================
export interface ISupervisor {
  /**
   * Supervisor কে execute করো
   * @param llm - Language model
   * @param input - Human input
   * @returns Final output
   */
  run(llm: any, input: string): Promise<{ output: string; history: string[] }>;

  /**
   * Agent register করো
   */
  registerAgent(agent: AgentDefinition): void;

  /**
   * Registered agents দাও
   */
  listAgents(): string[];
}

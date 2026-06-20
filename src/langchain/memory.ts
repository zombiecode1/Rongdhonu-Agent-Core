/**
 * ZombieCoder — Memory Interfaces
 *
 * langchain-core memory.ts pattern অনুসারে তৈরি।
 * Memory হলো conversation history store করার system।
 *
 * Types:
 * - BufferMemory → simple conversation buffer
 * - SummaryMemory → conversation summary store করে
 * - VectorMemory → vector embeddings দিয়ে store
 * - EntityMemory → specific entities track করে
 */

// ============================================================
// Message Types
// ============================================================
export interface HumanMessage {
  type: "human";
  content: string;
  timestamp?: string;
}

export interface AIMessage {
  type: "ai";
  content: string;
  timestamp?: string;
}

export type Message = HumanMessage | AIMessage;

// ============================================================
// Memory Input/Output
// ============================================================
export interface MemoryInput {
  /** Memory type */
  type: "buffer" | "summary" | "vector" | "entity";
  /** Max messages to keep (for buffer) */
  maxMessages?: number;
  /** Summary threshold (for summary) */
  summaryThreshold?: number;
  /** Embedding function (for vector) */
  embeddingFn?: (text: string) => Promise<number[]>;
}

export interface MemoryOutput {
  /** All messages */
  messages: Message[];
  /** Formatted history string */
  history: string;
  /** Token count estimate */
  tokenEstimate: number;
}

// ============================================================
// Memory Interface
// ============================================================
export interface IMemory {
  /**
   * Add a human message
   */
  addHumanMessage(content: string): void;

  /**
   * Add an AI message
   */
  addAIMessage(content: string): void;

  /**
   * Get all messages
   */
  getMessages(): Message[];

  /**
   * Get formatted history string
   */
  getHistoryAsString(): string;

  /**
   * Clear memory
   */
  clear(): void;

  /**
   * Get memory stats
   */
  getStats(): {
    messageCount: number;
    tokenEstimate: number;
    oldestTimestamp?: string;
    newestTimestamp?: string;
  };
}

// ============================================================
// Summary Memory Interface
// ============================================================
export interface ISummaryMemory extends IMemory {
  /**
   * Get summary of conversation
   */
  getSummary(): string;

  /**
   * Manually update summary
   */
  updateSummary(summary: string): void;
}

// ============================================================
// Vector Memory Interface
// ============================================================
export interface IVectorMemory extends IMemory {
  /**
   * Search memory by similarity
   */
  search(query: string, k?: number): Promise<Array<{
    message: Message;
    score: number;
  }>>;

  /**
   * Save memory to vector store
   */
  save(): Promise<void>;

  /**
   * Load memory from vector store
   */
  load(): Promise<void>;
}

// ============================================================
// Entity Memory Interface
// ============================================================
export interface IEntityMemory extends IMemory {
  /**
   * Get entity history
   */
  getEntityHistory(entity: string): Message[];

  /**
   * Get all tracked entities
   */
  getEntities(): string[];

  /**
   * Extract entities from text
   */
  extractEntities(text: string): string[];
}

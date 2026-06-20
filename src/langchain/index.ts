/**
 * ZombieCoder Agent Workstation — LangChain API Interfaces
 *
 * এই module গুলো langchain-core patterns অনুসারে তৈরি।
 * প্রতিটি interface একটি specific functionality handle করে।
 *
 * Architecture:
 * - agents    → Agent execution, tool calling, routing
 * - memory    → Conversation history, context management
 * - tools     → External tool integration
 * - retrievers→ Document retrieval
 * - vectorstores → Vector storage and similarity search
 * - llms      → Language model interfaces
 * - embeddings → Text embedding interfaces
 * - chains    → Multi-step execution pipelines
 * - documents → Document handling
 *
 * Usage:
 *   import { AgentExecutor, BufferMemory, ... } from '../langchain';
 */

// Re-export all interfaces
export * from "./agents";
export * from "./memory";
export * from "./tools";
export * from "./retrievers";
export * from "./vectorstores";
export * from "./llms";
export * from "./embeddings";
export * from "./chains";
export * from "./documents";

// ============================================================
// Version
// ============================================================
export const LANGCHAIN_API_VERSION = "1.0.0";
export const LANGCHAIN_COMPATIBLE_VERSION = "0.2.x";

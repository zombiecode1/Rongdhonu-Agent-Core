/**
 * ZombieCoder — LLM Interfaces
 *
 * langchain-core language_models pattern অনুসারে তৈরি।
 * LLM হলো language model এর interface।
 *
 * Types:
 * - BaseLLM → text completion
 * - ChatLLM → chat completion
 * - StreamingLLM → streaming output
 */

// ============================================================
// LLM Call Options
// ============================================================
export interface LLMCallOptions {
  /** Model name */
  model?: string;
  /** Temperature (0-2) */
  temperature?: number;
  /** Max tokens */
  maxTokens?: number;
  /** Stop sequences */
  stop?: string[];
  /** Top-p sampling */
  topP?: number;
  /** Frequency penalty */
  frequencyPenalty?: number;
  /** Presence penalty */
  presencePenalty?: number;
}

// ============================================================
// LLM Response
// ============================================================
export interface LLMResponse {
  /** Generated text */
  text: string;
  /** Token usage */
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  /** Model used */
  model?: string;
  /** Finish reason */
  finishReason?: string;
}

// ============================================================
// Base LLM Interface
// ============================================================
export interface IBaseLLM {
  /** Provider name */
  readonly name: string;
  /** Default model */
  readonly defaultModel: string;

  /**
   * Text generate করো
   */
  generate(prompt: string, options?: LLMCallOptions): Promise<LLMResponse>;

  /**
   * Provider health check
   */
  healthCheck(): Promise<boolean>;
}

// ============================================================
// Chat LLM Interface
// ============================================================
export interface IChatLLM extends IBaseLLM {
  /**
   * Chat messages দিয়ে generate করো
   */
  chat(
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
    options?: LLMCallOptions
  ): Promise<LLMResponse>;
}

// ============================================================
// Streaming LLM Interface
// ============================================================
export interface IStreamingLLM extends IChatLLM {
  /**
   * Streaming generate করো
   */
  stream(
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
    options?: LLMCallOptions
  ): AsyncGenerator<string, void, unknown>;
}

// ============================================================
// Embedding Model Interface (alias — see embeddings.ts for full interface)
// ============================================================
// Primary embedding interface is in embeddings.ts
// This is kept for backward compatibility
import type { IEmbeddingModel as IEmbeddingModelFromEmbeddings } from "./embeddings";
export type IEmbeddingModelCompat = IEmbeddingModelFromEmbeddings;

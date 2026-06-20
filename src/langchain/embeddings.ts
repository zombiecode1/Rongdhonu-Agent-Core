/**
 * ZombieCoder — Embedding Interfaces
 *
 * Embedding হলো text কে vector representation এ convert করার process।
 * RAG (Retrieval Augmented Generation) এ ব্যবহৃত হয়।
 *
 * Models:
 * - OpenAI text-embedding-3-small
 * - Google embedding-001
 * - Local models (ONNX)
 */

// ============================================================
// Embedding Request/Response
// ============================================================
export interface EmbeddingRequest {
  /** Text to embed */
  text: string;
  /** Model to use */
  model?: string;
}

export interface EmbeddingResponse {
  /** Embedding vector */
  embedding: number[];
  /** Model used */
  model: string;
  /** Token count */
  tokens: number;
}

// ============================================================
// Batch Embedding
// ============================================================
export interface BatchEmbeddingRequest {
  /** Texts to embed */
  texts: string[];
  /** Model to use */
  model?: string;
  /** Batch size (for chunking) */
  batchSize?: number;
}

export interface BatchEmbeddingResponse {
  /** Embeddings */
  embeddings: number[][];
  /** Models used */
  model: string;
  /** Total tokens */
  totalTokens: number;
}

// ============================================================
// Embedding Model Interface
// ============================================================
export interface IEmbeddingModel {
  /** Model name */
  readonly name: string;
  /** Embedding dimension */
  readonly dimension: number;
  /** Max tokens per input */
  readonly maxTokens: number;

  /**
   * Single text embed করো
   */
  embed(text: string): Promise<EmbeddingResponse>;

  /**
   * Batch embed
   */
  embedBatch(request: BatchEmbeddingRequest): Promise<BatchEmbeddingResponse>;

  /**
   * Model health check
   */
  healthCheck(): Promise<boolean>;
}

// ============================================================
// Embedding Store Interface (combines model + storage)
// ============================================================
export interface IEmbeddingService {
  /** Embedding model */
  readonly model: IEmbeddingModel;

  /**
   * Text embed ও store করো
   */
  embedAndStore(text: string, metadata?: Record<string, unknown>): Promise<string>;

  /**
   * Search by text
   */
  search(query: string, k?: number): Promise<Array<{
    text: string;
    score: number;
    metadata?: Record<string, unknown>;
  }>>;

  /**
   * Delete by ID
   */
  delete(id: string): Promise<void>;
}

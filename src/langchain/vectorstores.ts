/**
 * ZombieCoder — Vector Store Interfaces
 *
 * langchain-core vectorstores pattern অনুসারে তৈরি।
 * Vector Store হলো embeddings store ও search করার system।
 *
 * Supports:
 * - PostgreSQL (pgvector)
 * - ChromaDB
 * - In-Memory
 */

import type { Document } from "./documents";

// ============================================================
// Vector Store Configuration
// ============================================================
export interface VectorStoreConfig {
  /** Store type */
  type: "pgvector" | "chroma" | "memory";
  /** Connection string (for external stores) */
  connectionString?: string;
  /** Collection/table name */
  collectionName: string;
  /** Embedding dimension */
  dimension: number;
  /** Distance metric */
  distanceMetric: "cosine" | "l2" | "inner_product";
}

// ============================================================
// Vector Store Entry
// ============================================================
export interface VectorEntry {
  /** Unique ID */
  id: string;
  /** Document content */
  document: Document;
  /** Vector embedding */
  embedding: number[];
  /** Metadata */
  metadata?: Record<string, unknown>;
}

// ============================================================
// Similarity Search Result
// ============================================================
export interface SimilarityResult {
  /** Document */
  document: Document;
  /** Similarity score (0-1, higher = more similar) */
  score: number;
  /** Entry ID */
  id: string;
}

// ============================================================
// Vector Store Interface
// ============================================================
export interface IVectorStore {
  /** Store config */
  readonly config: VectorStoreConfig;

  /**
   * Documents add করো
   */
  add(documents: Document[], embeddings: number[][]): Promise<string[]>;

  /**
   * Similarity search
   */
  similaritySearch(
    query: number[],
    k?: number,
    filter?: Record<string, unknown>
  ): Promise<SimilarityResult[]>;

  /**
   * Delete by ID
   */
  delete(ids: string[]): Promise<void>;

  /**
   * Get entry by ID
   */
  get(id: string): Promise<VectorEntry | null>;

  /**
   * Total entries count
   */
  count(): Promise<number>;

  /**
   * Store stats
   */
  stats(): Promise<{
    totalEntries: number;
    dimension: number;
    collectionName: string;
  }>;
}

// ============================================================
// Embedding Store Interface (combines embedding + storage)
// ============================================================
export interface IEmbeddingStore extends IVectorStore {
  /**
   * Text add করো (auto-embed)
   */
  addText(documents: Document[]): Promise<string[]>;

  /**
   * Text search (auto-embed query)
   */
  textSearch(
    query: string,
    k?: number,
    filter?: Record<string, unknown>
  ): Promise<SimilarityResult[]>;
}

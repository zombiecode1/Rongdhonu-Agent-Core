/**
 * ZombieCoder — Retriever Interfaces
 *
 * langchain-core retrievers pattern অনুসারে তৈরি।
 * Retriever হলো document retrieve করার system (RAG এর জন্য)।
 *
 * Flow:
 *   Query → Retriever → Relevant Documents → LLM
 */

import type { Document } from "./documents";

// ============================================================
// Retriever Input
// ============================================================
export interface RetrieverInput {
  /** Search query */
  query: string;
  /** Number of results to return */
  k?: number;
  /** Score threshold */
  scoreThreshold?: number;
  /** Additional filters */
  filter?: Record<string, unknown>;
}

// ============================================================
// Retriever Output
// ============================================================
export interface RetrieverOutput {
  /** Retrieved documents */
  documents: Document[];
  /** Scores (if similarity-based) */
  scores?: number[];
  /** Search metadata */
  metadata?: Record<string, unknown>;
}

// ============================================================
// Retriever Interface
// ============================================================
export interface IRetriever {
  /**
   * Documents retrieve করো
   */
  retrieve(input: RetrieverInput): Promise<RetrieverOutput>;

  /**
   * Retriever type
   */
  readonly type: string;
}

// ============================================================
// Specific Retriever Types
// ============================================================

/** Vector similarity retriever */
export interface VectorRetriever extends IRetriever {
  type: "vector";
  /** Embedding function */
  embeddingFn: (text: string) => Promise<number[]>;
}

/** BM25 keyword retriever */
export interface BM25Retriever extends IRetriever {
  type: "bm25";
  /** Index statistics */
  stats: {
    totalDocuments: number;
    averageLength: number;
  };
}

/** Hybrid retriever (vector + keyword) */
export interface HybridRetriever extends IRetriever {
  type: "hybrid";
  /** Weight for vector search */
  vectorWeight: number;
  /** Weight for keyword search */
  keywordWeight: number;
}

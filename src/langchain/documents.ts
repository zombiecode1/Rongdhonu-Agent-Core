/**
 * ZombieCoder — Document Interfaces
 *
 * Document হলো text content এর structured representation।
 * RAG, retrieval, এবং processing এ ব্যবহৃত হয়।
 */

// ============================================================
// Document
// ============================================================
export interface Document {
  /** Document content */
  pageContent: string;
  /** Document metadata */
  metadata: {
    /** Source file/URL */
    source?: string;
    /** Page number (for PDFs) */
    page?: number;
    /** Chunk index */
    chunkIndex?: number;
    /** Total chunks */
    totalChunks?: number;
    /** Custom metadata */
    [key: string]: unknown;
  };
  /** Document ID (optional) */
  id?: string;
}

// ============================================================
// Document Loader Interface
// ============================================================
export interface IDocumentLoader {
  /** Loader type */
  readonly type: string;

  /**
   * Load documents from source
   */
  load(source: string): Promise<Document[]>;
}

// ============================================================
// Text Splitter Interface
// ============================================================
export interface ITextSplitter {
  /** Splitter type */
  readonly type: string;

  /**
   * Split text into chunks
   */
  split(text: string): Promise<string[]>;

  /**
   * Split documents into chunks
   */
  splitDocuments(documents: Document[]): Promise<Document[]>;
}

// ============================================================
// Document Transformer Interface
// ============================================================
export interface IDocumentTransformer {
  /**
   * Transform documents
   */
  transform(documents: Document[]): Promise<Document[]>;
}

// ============================================================
// Available Loaders
// ============================================================
export type LoaderType =
  | "text"      // Plain text files
  | "pdf"       // PDF documents
  | "html"      // HTML pages
  | "markdown"  // Markdown files
  | "csv"       // CSV files
  | "json"      // JSON files
  | "web"       // Web pages (fetch)
  | "directory"; // Directory of files

// ============================================================
// Available Splitters
// ============================================================
export type SplitterType =
  | "character"    // Split by character count
  | "recursive"    // Recursive character splitting
  | "token"        // Split by token count
  | "markdown"     // Split by markdown headers
  | "code";        // Split by code structure

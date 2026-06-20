/**
 * ZombieCoder Agent Workstation — Structured Logger
 *
 * সিস্টেমের প্রতিটি request, response, error এবং event লগ করে।
 *
 * Log Structure:
 * - logs/success.log   → সফল requests (2xx, 3xx)
 * - logs/failure.log   → ব্যর্থ requests (4xx, 5xx) + application errors
 * - logs/audit.log     → সব ধরনের request (audit trail)
 * - logs/runtime.log   → server startup, shutdown, provider status
 *
 * Each log entry contains:
 * - ISO-8601 timestamp
 * - Request ID (UUID for tracking)
 * - HTTP method + path
 * - Status code
 * - Duration in ms
 * - Client IP
 * - User agent (if available)
 * - Request body hash (for POST/PUT, not full body for security)
 * - Error message (if any)
 * - Session ID (for WebSocket or multi-request tracking)
 *
 * Daily rotation: Each day gets a new file suffix (e.g., success-2026-06-20.log)
 * Old files kept for 30 days, then auto-cleaned.
 */

import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import * as http from "http";

// ============================================================
// Directory Setup
// ============================================================
const LOG_DIR = path.join(__dirname, "..", "..", "logs");
const LOG_SUCCESS = path.join(LOG_DIR, "success.log");
const LOG_FAILURE = path.join(LOG_DIR, "failure.log");
const LOG_AUDIT = path.join(LOG_DIR, "audit.log");
const LOG_RUNTIME = path.join(LOG_DIR, "runtime.log");

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

// ============================================================
// Types
// ============================================================
export type LogLevel = "INFO" | "WARN" | "ERROR" | "FATAL" | "DEBUG";
export type LogCategory = "success" | "failure" | "audit" | "runtime";

export interface LogEntry {
  /** ISO-8601 timestamp */
  timestamp: string;
  /** Unique request ID for tracking across services */
  requestId: string;
  /** Log level */
  level: LogLevel;
  /** Log category (determines which file) */
  category: LogCategory;
  /** HTTP method (GET, POST, etc.) */
  method: string;
  /** Request path */
  path: string;
  /** HTTP status code */
  status?: number;
  /** Duration in milliseconds */
  durationMs?: number;
  /** Client IP address */
  ip: string;
  /** User agent string */
  userAgent?: string;
  /** Request body hash (SHA-256, first 16 chars) */
  bodyHash?: string;
  /** Error message (if applicable) */
  error?: string;
  /** Stack trace (for application errors) */
  stack?: string;
  /** Additional metadata */
  meta?: Record<string, unknown>;
}

// ============================================================
// Utility Functions
// ============================================================

/**
 * Generate a unique request ID for tracking
 * Format: rqt_<timestamp_base36>_<random_6chars>
 */
function generateRequestId(): string {
  const ts = Date.now().toString(36);
  const rand = crypto.randomBytes(3).toString("hex");
  return `rqt_${ts}_${rand}`;
}

/**
 * Get current ISO timestamp
 */
function getTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Hash request body for security (don't log full body)
 * Returns first 16 chars of SHA-256 hash
 */
function hashBody(body: string): string {
  return crypto.createHash("sha256").update(body).digest("hex").substring(0, 16);
}

/**
 * Get today's date suffix for file rotation
 * Format: YYYY-MM-DD
 */
function getDateSuffix(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Get the appropriate log file path with daily rotation
 */
function getRotatedPath(basePath: string): string {
  const dir = path.dirname(basePath);
  const ext = path.extname(basePath);
  const name = path.basename(basePath, ext);
  const dateSuffix = getDateSuffix();
  return path.join(dir, `${name}-${dateSuffix}${ext}`);
}

// ============================================================
// Core Logger Class
// ============================================================
class ZombieLogger {
  private requestCount: number = 0;
  private sessionStartTime: Date = new Date();

  /**
   * Generate a new request ID
   */
  newRequestId(): string {
    return generateRequestId();
  }

  /**
   * Get current session uptime in seconds
   */
  getSessionUptime(): number {
    return Math.floor((Date.now() - this.sessionStartTime.getTime()) / 1000);
  }

  /**
   * Get total requests processed in this session
   */
  getRequestCount(): number {
    return this.requestCount;
  }

  /**
   * Core log method — writes to appropriate file(s) based on level and status
   */
  log(entry: LogEntry): void {
    this.requestCount++;
    const line = this.formatEntry(entry);

    // Console output (color-coded)
    this.writeToConsole(entry, line);

    // File output based on category
    this.writeToFile(entry.category, line);

    // Audit always gets everything
    this.writeToFile("audit", line);
  }

  /**
   * Format a log entry into a structured JSON line
   * Each line is a valid JSON object for easy parsing
   */
  private formatEntry(entry: LogEntry): string {
    const obj: Record<string, unknown> = {
      ts: entry.timestamp,
      rid: entry.requestId,
      lvl: entry.level,
      cat: entry.category,
      method: entry.method,
      path: entry.path,
    };

    if (entry.status !== undefined) obj.status = entry.status;
    if (entry.durationMs !== undefined) obj.dur = entry.durationMs;
    if (entry.ip) obj.ip = entry.ip;
    if (entry.userAgent) obj.ua = entry.userAgent;
    if (entry.bodyHash) obj.bhash = entry.bodyHash;
    if (entry.error) obj.err = entry.error;
    if (entry.stack) obj.stack = entry.stack;
    if (entry.meta) obj.meta = entry.meta;

    return JSON.stringify(obj);
  }

  /**
   * Write to console with color coding
   */
  private writeToConsole(entry: LogEntry, line: string): void {
    const colors: Record<LogLevel, string> = {
      INFO: "\x1b[32m",    // Green
      WARN: "\x1b[33m",    // Yellow
      ERROR: "\x1b[31m",   // Red
      FATAL: "\x1b[35m",   // Magenta
      DEBUG: "\x1b[36m",   // Cyan
    };
    const reset = "\x1b[0m";
    const color = colors[entry.level] || "";

    // Compact console format
    const compact = `[${entry.timestamp}] ${entry.level} | ${entry.method} ${entry.path} | ${entry.status ?? "-"} | ${entry.durationMs ?? 0}ms | ${entry.ip}${entry.error ? " | ERR: " + entry.error : ""}`;

    if (entry.level === "ERROR" || entry.level === "FATAL") {
      console.error(`${color}${compact}${reset}`);
    } else if (entry.level === "WARN") {
      console.warn(`${color}${compact}${reset}`);
    } else if (entry.level === "DEBUG") {
      console.debug(`${color}${compact}${reset}`);
    } else {
      console.log(`${color}${compact}${reset}`);
    }
  }

  /**
   * Append a line to the specified log file
   */
  private writeToFile(category: LogCategory, line: string): void {
    try {
      const baseMap: Record<LogCategory, string> = {
        success: LOG_SUCCESS,
        failure: LOG_FAILURE,
        audit: LOG_AUDIT,
        runtime: LOG_RUNTIME,
      };
      const filePath = getRotatedPath(baseMap[category]);
      fs.appendFileSync(filePath, line + "\n");
    } catch {
      // Silently fail — we don't want logging to crash the server
    }
  }

  // ============================================================
  // Convenience Methods
  // ============================================================

  /**
   * Log a successful request (2xx, 3xx)
   */
  success(
    requestId: string,
    method: string,
    path: string,
    status: number,
    durationMs: number,
    ip: string,
    meta?: Record<string, unknown>
  ): void {
    this.log({
      timestamp: getTimestamp(),
      requestId,
      level: "INFO",
      category: "success",
      method,
      path,
      status,
      durationMs,
      ip,
      meta,
    });
  }

  /**
   * Log a failed request (4xx, 5xx)
   */
  failure(
    requestId: string,
    method: string,
    path: string,
    status: number,
    durationMs: number,
    ip: string,
    error?: string,
    meta?: Record<string, unknown>
  ): void {
    this.log({
      timestamp: getTimestamp(),
      requestId,
      level: status >= 500 ? "ERROR" : "WARN",
      category: "failure",
      method,
      path,
      status,
      durationMs,
      ip,
      error,
      meta,
    });
  }

  /**
   * Log an application error (not HTTP, but internal)
   */
  appError(
    requestId: string,
    method: string,
    path: string,
    ip: string,
    error: string,
    stack?: string,
    meta?: Record<string, unknown>
  ): void {
    this.log({
      timestamp: getTimestamp(),
      requestId,
      level: "ERROR",
      category: "failure",
      method,
      path,
      status: 500,
      ip,
      error,
      stack,
      meta,
    });
  }

  /**
   * Log a fatal error (server crash, etc.)
   */
  fatal(
    requestId: string,
    method: string,
    path: string,
    ip: string,
    error: string,
    stack?: string
  ): void {
    this.log({
      timestamp: getTimestamp(),
      requestId,
      level: "FATAL",
      category: "failure",
      method,
      path,
      status: 500,
      ip,
      error,
      stack,
    });
  }

  /**
   * Log debug information
   */
  debug(
    requestId: string,
    method: string,
    path: string,
    ip: string,
    message: string,
    meta?: Record<string, unknown>
  ): void {
    this.log({
      timestamp: getTimestamp(),
      requestId,
      level: "DEBUG",
      category: "audit",
      method,
      path,
      ip,
      error: message,
      meta,
    });
  }

  /**
   * Log runtime events (startup, shutdown, provider status)
   */
  runtime(message: string, meta?: Record<string, unknown>): void {
    const entry: LogEntry = {
      timestamp: getTimestamp(),
      requestId: "sys",
      level: "INFO",
      category: "runtime",
      method: "SYSTEM",
      path: "/runtime",
      ip: "127.0.0.1",
      error: message,
      meta: {
        ...meta,
        uptime: this.getSessionUptime(),
        totalRequests: this.requestCount,
      },
    };
    this.log(entry);
  }

  // ============================================================
  // Log Reading (for /api/logs endpoint)
  // ============================================================

  /**
   * Read recent log entries from a specific file
   */
  readRecent(category: LogCategory, count: number = 100): string[] {
    try {
      const baseMap: Record<LogCategory, string> = {
        success: LOG_SUCCESS,
        failure: LOG_FAILURE,
        audit: LOG_AUDIT,
        runtime: LOG_RUNTIME,
      };
      const filePath = getRotatedPath(baseMap[category]);
      if (!fs.existsSync(filePath)) return ["(no logs yet)"];
      const content = fs.readFileSync(filePath, "utf-8");
      const lines = content.trim().split("\n").filter(Boolean);
      return lines.slice(-count);
    } catch {
      return ["(error reading log file)"];
    }
  }

  /**
   * Read all categories combined (most recent first)
   */
  readAll(count: number = 50): string[] {
    const all: string[] = [];
    for (const cat of ["audit", "success", "failure", "runtime"] as LogCategory[]) {
      all.push(...this.readRecent(cat, count));
    }
    // Sort by timestamp (newest first)
    return all
      .sort((a, b) => {
        try {
          const aTs = JSON.parse(a).ts || "";
          const bTs = JSON.parse(b).ts || "";
          return bTs.localeCompare(aTs);
        } catch {
          return 0;
        }
      })
      .slice(0, count);
  }

  /**
   * Get log statistics
   */
  getStats(): Record<string, unknown> {
    const stats: Record<string, unknown> = {
      sessionUptime: this.getSessionUptime(),
      totalRequests: this.requestCount,
      sessionStart: this.sessionStartTime.toISOString(),
    };

    for (const cat of ["success", "failure", "audit", "runtime"] as LogCategory[]) {
      try {
        const baseMap: Record<LogCategory, string> = {
          success: LOG_SUCCESS,
          failure: LOG_FAILURE,
          audit: LOG_AUDIT,
          runtime: LOG_RUNTIME,
        };
        const filePath = getRotatedPath(baseMap[cat]);
        if (fs.existsSync(filePath)) {
          const content = fs.readFileSync(filePath, "utf-8");
          const lines = content.trim().split("\n").filter(Boolean);
          stats[`${cat}Count`] = lines.length;
        } else {
          stats[`${cat}Count`] = 0;
        }
      } catch {
        stats[`${cat}Count`] = 0;
      }
    }

    return stats;
  }

  // ============================================================
  // Log Cleanup (older than 30 days)
  // ============================================================
  cleanup(maxAgeDays: number = 30): void {
    try {
      const files = fs.readdirSync(LOG_DIR);
      const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;

      for (const file of files) {
        const filePath = path.join(LOG_DIR, file);
        const stat = fs.statSync(filePath);
        if (stat.isFile() && stat.mtimeMs < cutoff) {
          fs.unlinkSync(filePath);
          console.log(`[LOGGER] Cleaned up old log: ${file}`);
        }
      }
    } catch {
      // Silent fail for cleanup
    }
  }
}

// ============================================================
// Export Singleton Instance
// ============================================================
export const logger = new ZombieLogger();

/**
 * HTTP middleware that wraps a handler with logging
 * Automatically tracks request ID, duration, status, and errors
 */
export function createLoggedHandler(
  handler: (
    req: http.IncomingMessage,
    res: http.ServerResponse,
    requestId: string
  ) => Promise<void>
) {
  return async (req: http.IncomingMessage, res: http.ServerResponse) => {
    const requestId = logger.newRequestId();
    const startTime = Date.now();
    const clientIp = (req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown") as string;
    const userAgent = (req.headers["user-agent"] || "") as string;

    // Capture response statusCode
    const originalWriteHead = res.writeHead.bind(res);
    let capturedStatus = 200;

    try {
      await handler(req, res, requestId);
      capturedStatus = res.statusCode || 200;
      const duration = Date.now() - startTime;

      if (capturedStatus >= 400) {
        logger.failure(requestId, req.method || "GET", req.url || "/", capturedStatus, duration, clientIp);
      } else {
        logger.success(requestId, req.method || "GET", req.url || "/", capturedStatus, duration, clientIp);
      }
    } catch (err) {
      const duration = Date.now() - startTime;
      const errMsg = err instanceof Error ? err.message : String(err);
      const errStack = err instanceof Error ? err.stack : undefined;
      logger.appError(requestId, req.method || "GET", req.url || "/", clientIp, errMsg, errStack);
      throw err;
    }
  };
}

/**
 * Read recent logs from all categories
 */
export function getRecentLogs(count: number = 100): string[] {
  return logger.readAll(count);
}

/**
 * Get logger statistics
 */
export function getLoggerStats(): Record<string, unknown> {
  return logger.getStats();
}

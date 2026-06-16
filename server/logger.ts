/**
 * ZombieCoder Logger
 *
 * প্রতিটি request log করে — কে, কখন, কোন time-এ, কোন endpoint-এ,
 * কীভাবে (method), কত সময় লেগেছে (duration), IP, response status
 *
 * Log ফরম্যাট: [ISO_TIMESTAMP] LEVEL | METHOD /path | STATUS | ${DURATION}ms | IP | BODY
 * ফাইল: logs/server.log (daily rotation)
 */

import * as fs from "fs";
import * as path from "path";

const LOG_DIR = path.join(__dirname, "..", "logs");
const LOG_FILE = path.join(LOG_DIR, "server.log");

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

export type LogLevel = "INFO" | "WARN" | "ERROR" | "DEBUG";

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  ip: string;
  body?: string;
  error?: string;
}

function getTimestamp(): string {
  return new Date().toISOString();
}

function formatLog(entry: LogEntry): string {
  const parts = [
    `[${entry.timestamp}]`,
    entry.level,
    "|",
    entry.method,
    entry.path,
    "|",
    entry.status,
    "|",
    `${entry.durationMs}ms`,
    "|",
    entry.ip,
  ];

  if (entry.body) {
    // Truncate long bodies
    const b = entry.body.length > 500 ? entry.body.substring(0, 500) + "..." : entry.body;
    parts.push("|", b);
  }

  if (entry.error) {
    parts.push("| ERROR:", entry.error);
  }

  return parts.join(" ");
}

function writeToFile(line: string): void {
  try {
    fs.appendFileSync(LOG_FILE, line + "\n");
  } catch {
    // Silently fail if we can't write to log
  }
}

function writeToConsole(entry: LogEntry, line: string): void {
  if (entry.level === "ERROR") {
    console.error(line);
  } else if (entry.level === "WARN") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function log(entry: LogEntry): void {
  const line = formatLog(entry);
  writeToFile(line);
  writeToConsole(entry, line);
}

export function info(method: string, path: string, status: number, durationMs: number, ip: string, body?: string): void {
  log({
    timestamp: getTimestamp(),
    level: "INFO",
    method,
    path,
    status,
    durationMs,
    ip,
    body,
  });
}

export function warn(method: string, path: string, status: number, durationMs: number, ip: string, error: string): void {
  log({
    timestamp: getTimestamp(),
    level: "WARN",
    method,
    path,
    status,
    durationMs,
    ip,
    error,
  });
}

export function error(method: string, path: string, status: number, durationMs: number, ip: string, error: string): void {
  log({
    timestamp: getTimestamp(),
    level: "ERROR",
    method,
    path,
    status,
    durationMs,
    ip,
    error,
  });
}

// HTTP middleware wrapper
export function createLogMiddleware(
  handler: (req: any, res: any, logEntry: Partial<LogEntry>) => Promise<void>
) {
  return async (req: any, res: any): Promise<void> => {
    const start = Date.now();
    const logEntry: Partial<LogEntry> = {
      timestamp: getTimestamp(),
      method: req.method,
      path: req.url || "/",
      ip: req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown",
    };

    // Capture body for POST/PUT
    if (req.method === "POST" || req.method === "PUT") {
      const body = await readBody(req);
      logEntry.body = body;
      req.body = body;
    }

    try {
      await handler(req, res, logEntry);

      const duration = Date.now() - start;
      logEntry.status = res.statusCode || 200;
      logEntry.durationMs = duration;

      if (res.statusCode >= 500) {
        log({
          ...logEntry as LogEntry,
          level: "ERROR",
        });
      } else if (res.statusCode >= 400) {
        log({
          ...logEntry as LogEntry,
          level: "WARN",
        });
      } else {
        log({
          ...logEntry as LogEntry,
          level: "INFO",
        });
      }
    } catch (err) {
      const duration = Date.now() - start;
      log({
        ...logEntry as LogEntry,
        timestamp: getTimestamp(),
        level: "ERROR",
        status: 500,
        durationMs: duration,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  };
}

export function getRecentLogs(count = 100): string[] {
  try {
    if (!fs.existsSync(LOG_FILE)) return ["(no logs yet)"];
    const content = fs.readFileSync(LOG_FILE, "utf-8");
    const lines = content.trim().split("\n");
    return lines.slice(-count);
  } catch {
    return ["(error reading log file)"];
  }
}

function readBody(req: any): Promise<string> {
  return new Promise((resolve) => {
    let body = "";
    if (typeof req.on === "function") {
      req.on("data", (c: string) => body += c);
      req.on("end", () => resolve(body));
    } else {
      resolve("");
    }
  });
}

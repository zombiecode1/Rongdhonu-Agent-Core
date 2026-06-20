/**
 * ZombieCoder Logger
 *
 * প্রতিটি request log করে — কে, কখন, কোন time-এ, কোন endpoint-এ,
 * কীভাবে (method), কত সময় লেগেছে (duration), IP, response status
 *
 * Log ফরম্যাট: [ISO_TIMESTAMP] LEVEL | METHOD /path | STATUS | ${DURATION}ms | IP | BODY
 * ফাইল: logs/server.log (daily rotation)
 */

import * as fs from "fs";
import * as path from "path";
import * as http from "http";

const LOG_DIR = path.join(__dirname, "..", "..", "logs");
const LOG_FILE = path.join(LOG_DIR, "server.log");

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

interface LogEntry {
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR";
  method: string;
  path: string;
  status?: number;
  durationMs?: number;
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
    entry.status ?? "-",
    "|",
    `${entry.durationMs ?? 0}ms`,
    "|",
    entry.ip,
  ];

  if (entry.body) {
    const b = entry.body.length > 500 ? entry.body.substring(0, 500) + "..." : entry.body;
    parts.push("|", b);
  }

  if (entry.error) {
    parts.push("| ERROR:", entry.error);
  }

  return parts.join(" ");
}

function writeToFile(line: string) {
  try {
    fs.appendFileSync(LOG_FILE, line + "\n");
  } catch {
    // Silently fail if we can't write to log
  }
}

function writeToConsole(entry: LogEntry, line: string) {
  if (entry.level === "ERROR") {
    console.error(line);
  } else if (entry.level === "WARN") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function log(entry: LogEntry) {
  const line = formatLog(entry);
  writeToFile(line);
  writeToConsole(entry, line);
}

export function info(method: string, logPath: string, status: number, durationMs: number, ip: string, body?: string) {
  log({
    timestamp: getTimestamp(),
    level: "INFO",
    method,
    path: logPath,
    status,
    durationMs,
    ip,
    body,
  });
}

export function warn(method: string, logPath: string, status: number, durationMs: number, ip: string, errMsg?: string) {
  log({
    timestamp: getTimestamp(),
    level: "WARN",
    method,
    path: logPath,
    status,
    durationMs,
    ip,
    error: errMsg,
  });
}

export function error(method: string, logPath: string, status: number, durationMs: number, ip: string, errMsg?: string) {
  log({
    timestamp: getTimestamp(),
    level: "ERROR",
    method,
    path: logPath,
    status,
    durationMs,
    ip,
    error: errMsg,
  });
}

// HTTP middleware wrapper
export function createLogMiddleware(handler: (req: http.IncomingMessage, res: http.ServerResponse, logEntry: Partial<LogEntry>) => Promise<void>) {
  return async (req: http.IncomingMessage, res: http.ServerResponse) => {
    const start = Date.now();
    const logEntry: Partial<LogEntry> = {
      timestamp: getTimestamp(),
      method: req.method || "GET",
      path: req.url || "/",
      ip: (req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown") as string,
    };

    if (req.method === "POST" || req.method === "PUT") {
      const body = await readBody(req);
      logEntry.body = body;
      (req as any).body = body;
    }

    try {
      await handler(req, res, logEntry);
      const duration = Date.now() - start;
      logEntry.status = res.statusCode || 200;
      logEntry.durationMs = duration;

      if (res.statusCode && res.statusCode >= 500) {
        log({ ...logEntry, level: "ERROR" } as LogEntry);
      } else if (res.statusCode && res.statusCode >= 400) {
        log({ ...logEntry, level: "WARN" } as LogEntry);
      } else {
        log({ ...logEntry, level: "INFO" } as LogEntry);
      }
    } catch (err) {
      const duration = Date.now() - start;
      log({
        timestamp: getTimestamp(),
        level: "ERROR",
        method: logEntry.method || "UNKNOWN",
        path: logEntry.path || "/",
        status: 500,
        durationMs: duration,
        ip: logEntry.ip || "unknown",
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

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = "";
    if (typeof req.on === "function") {
      req.on("data", (c: Buffer) => (body += c));
      req.on("end", () => resolve(body));
    } else {
      resolve("");
    }
  });
}

/**
 * HTTP Tools
 * কাজ: HTTP GET/POST requests করা
 * LangChain equivalent: RequestsGetTool, RequestsPostTool
 */

import { BaseTool, ToolDefinition, ToolResult } from "../tool-base";

export interface HttpHeaders {
  [key: string]: string;
}

// ============================================================
// Requests GET Tool
// ============================================================
export class RequestsGetTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "requests_get",
    description: "Make HTTP GET request to a URL. Returns the response body text.",
    parameters: {
      url: { type: "string", description: "URL to fetch", required: true },
      headers: { type: "string", description: "Headers as JSON string (optional)", required: false },
    },
  };

  private defaultHeaders: HttpHeaders;
  private maxOutputLength: number;

  constructor(options: { headers?: HttpHeaders; maxOutputLength?: number } = {}) {
    super();
    this.defaultHeaders = options.headers ?? {};
    this.maxOutputLength = options.maxOutputLength ?? 5000;
  }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const url = String(input.url);
      const extraHeaders: HttpHeaders = input.headers
        ? JSON.parse(String(input.headers))
        : {};

      const response = await fetch(url, {
        method: "GET",
        headers: { ...this.defaultHeaders, ...extraHeaders },
        signal: AbortSignal.timeout(15000),
      });

      const text = await response.text();
      const truncated = text.length > this.maxOutputLength
        ? text.substring(0, this.maxOutputLength) + "\n... (truncated)"
        : text;

      return {
        success: response.ok,
        output: `Status: ${response.status}\nContent-Type: ${response.headers.get("content-type")}\n\n${truncated}`,
      };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

// ============================================================
// Requests POST Tool
// ============================================================
export class RequestsPostTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "requests_post",
    description: 'Make HTTP POST request. Input: JSON with "url" and "data" keys.',
    parameters: {
      url: { type: "string", description: "URL to POST to", required: true },
      data: { type: "string", description: "JSON body data as string", required: true },
      headers: { type: "string", description: "Extra headers as JSON string (optional)", required: false },
    },
  };

  private defaultHeaders: HttpHeaders;

  constructor(options: { headers?: HttpHeaders } = {}) {
    super();
    this.defaultHeaders = options.headers ?? {};
  }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const url = String(input.url);
      const body = String(input.data);
      const extraHeaders: HttpHeaders = input.headers
        ? JSON.parse(String(input.headers))
        : {};

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.defaultHeaders,
          ...extraHeaders,
        },
        body,
        signal: AbortSignal.timeout(30000),
      });

      const text = await response.text();
      return {
        success: response.ok,
        output: `Status: ${response.status}\n\n${text.substring(0, 5000)}`,
      };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

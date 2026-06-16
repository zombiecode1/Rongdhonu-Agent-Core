/**
 * Web Loader Tools
 * কাজ: ওয়েবসাইট থেকে content extract করা
 * LangChain equivalent: BeautifulSoupTransformer, WebBaseLoader
 */

import { BaseTool, ToolDefinition, ToolResult } from "../tool-base";

// ============================================================
// Web Base Loader - ওয়েবসাইট থেকে text বের করে
// ============================================================
export class WebBaseLoader extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "web_base_loader",
    description: "Fetch a webpage and extract text content. Useful for reading articles, docs, etc.",
    parameters: {
      url: { type: "string", description: "URL to fetch", required: true },
      selector: { type: "string", description: "CSS selector to extract specific content (optional)", required: false },
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const url = String(input.url);
      const response = await fetch(url, {
        headers: {
          "User-Agent": "ZombieCoder-Agent/2.0",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) {
        return { success: false, output: "", error: `HTTP ${response.status}` };
      }

      const html = await response.text();
      const text = this.extractText(html);
      const truncated = text.length > 5000
        ? text.substring(0, 5000) + "\n... (truncated)"
        : text;

      return { success: true, output: truncated };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }

  private extractText(html: string): string {
    let text = html;

    // Remove script and style tags
    text = text.replace(/<script[\s\S]*?<\/script>/gi, "");
    text = text.replace(/<style[\s\S]*?<\/style>/gi, "");

    // Extract title
    const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : "";

    // Extract meta description
    const metaMatch = text.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["']/i);
    const metaDesc = metaMatch ? metaMatch[1].trim() : "";

    // Remove all HTML tags
    text = text.replace(/<[^>]+>/g, " ");

    // Clean up whitespace
    text = text.replace(/\s+/g, " ").trim();

    // Prepend title and meta
    const parts: string[] = [];
    if (title) parts.push(`Title: ${title}`);
    if (metaDesc) parts.push(`Description: ${metaDesc}`);
    parts.push(`\nContent:\n${text}`);

    return parts.join("\n");
  }
}

// ============================================================
// HTML to Text Converter
// ============================================================
export class HtmlToTextTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "html_to_text",
    description: "Convert HTML string to plain text, removing all tags.",
    parameters: {
      html: { type: "string", description: "HTML content to convert", required: true },
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const html = String(input.html);
      let text = html;
      text = text.replace(/<script[\s\S]*?<\/script>/gi, "");
      text = text.replace(/<style[\s\S]*?<\/style>/gi, "");
      text = text.replace(/<br\s*\/?>/gi, "\n");
      text = text.replace(/<\/p>/gi, "\n\n");
      text = text.replace(/<\/h[1-6]>/gi, "\n\n");
      text = text.replace(/<[^>]+>/g, " ");
      text = text.replace(/\s+/g, " ").trim();

      return { success: true, output: text };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

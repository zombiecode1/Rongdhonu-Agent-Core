/**
 * Search Tool
 * কাজ: ইন্টারনেটে search করা
 * LangChain equivalent: DuckDuckGoSearchRun
 */

import { BaseTool, ToolDefinition, ToolResult } from "../tool-base";

// ============================================================
// DuckDuckGo Search - free search API
// ============================================================
export class DuckDuckGoSearchTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "duckduckgo_search",
    description: "Search the internet using DuckDuckGo. Returns search results with titles and snippets.",
    parameters: {
      query: { type: "string", description: "Search query", required: true },
      maxResults: { type: "number", description: "Max results to return (default: 5)", required: false },
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const query = String(input.query);
      const maxResults = Number(input.maxResults) || 5;

      // DuckDuckGo instant answer API
      const response = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
        { signal: AbortSignal.timeout(10000) }
      );

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await response.json();

      const results: string[] = [];

      // Abstract (main answer)
      if (data.AbstractText) {
        results.push(`**Abstract:** ${data.AbstractText}`);
        if (data.AbstractURL) results.push(`Source: ${data.AbstractURL}`);
      }

      // Related topics
      if (data.RelatedTopics?.length > 0) {
        for (const topic of data.RelatedTopics.slice(0, maxResults)) {
          if (topic.Text) {
            results.push(`- ${topic.Text}`);
          }
        }
      }

      // Answer
      if (data.Answer) {
        results.push(`**Answer:** ${data.Answer}`);
      }

      if (results.length === 0) {
        return { success: true, output: `No results found for: ${query}` };
      }

      return { success: true, output: results.join("\n") };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

// ============================================================
// Tavily Search (paid API, but better results)
// ============================================================
export class TavilySearchTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "tavily_search",
    description: "Search the internet using Tavily API. Higher quality results than basic search.",
    parameters: {
      query: { type: "string", description: "Search query", required: true },
      apiKey: { type: "string", description: "Tavily API key", required: true },
      maxResults: { type: "number", description: "Max results (default: 5)", required: false },
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const query = String(input.query);
      const apiKey = String(input.apiKey);
      const maxResults = Number(input.maxResults) || 5;

      const response = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          query,
          max_results: maxResults,
          include_answer: true,
        }),
        signal: AbortSignal.timeout(15000),
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await response.json();

      const results: string[] = [];
      if (data.answer) results.push(`**Answer:** ${data.answer}\n`);
      if (data.results) {
        for (const r of data.results) {
          results.push(`- ${r.title}\n  ${r.url}\n  ${r.content?.substring(0, 200)}`);
        }
      }

      return { success: true, output: results.join("\n\n") || "No results" };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

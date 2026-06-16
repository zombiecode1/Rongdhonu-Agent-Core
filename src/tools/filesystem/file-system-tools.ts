/**
 * File System Toolkit
 * কাজ: ফাইল ও ফোল্ডার manage করা
 * LangChain equivalent: ReadFileTool, WriteFileTool, ListDirectoryTool
 */

import * as fs from "fs/promises";
import * as path from "path";
import { BaseTool, ToolDefinition, ToolResult } from "../tool-base";

// ============================================================
// List Directory Tool - ফোল্ডারের ভিতরে কী আছে দেখা
// ============================================================
export class ListDirectoryTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "list_directory",
    description: "List files and directories in a given path. Returns names with / for directories.",
    parameters: {
      path: { type: "string", description: "Directory path to list", required: true },
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const dirPath = String(input.path);
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      const listing = entries
        .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
        .join("\n");
      return { success: true, output: listing || "(empty directory)" };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

// ============================================================
// Read File Tool - ফাইল পড়া
// ============================================================
export class ReadFileTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "read_file",
    description: "Read the contents of a file. Returns the text content.",
    parameters: {
      path: { type: "string", description: "File path to read", required: true },
      maxChars: { type: "number", description: "Max characters to return (default: 5000)", required: false },
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const filePath = String(input.path);
      const maxChars = Number(input.maxChars) || 5000;
      const content = await fs.readFile(filePath, "utf-8");
      const truncated = content.length > maxChars
        ? content.substring(0, maxChars) + `\n... (truncated, total ${content.length} chars)`
        : content;
      return { success: true, output: truncated };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

// ============================================================
// Write File Tool - ফাইল লেখা
// ============================================================
export class WriteFileTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "write_file",
    description: "Write content to a file. Creates parent directories if needed.",
    parameters: {
      path: { type: "string", description: "File path to write", required: true },
      content: { type: "string", description: "Content to write", required: true },
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const filePath = String(input.path);
      const content = String(input.content);
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, content, "utf-8");
      return { success: true, output: `Successfully wrote ${content.length} bytes to ${filePath}` };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

// ============================================================
// Search in File Tool - ফাইলের ভিতরে search করা
// ============================================================
export class SearchInFileTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: "search_in_file",
    description: "Search for a pattern in a file and return matching lines with line numbers.",
    parameters: {
      path: { type: "string", description: "File path to search in", required: true },
      pattern: { type: "string", description: "Search pattern (string or regex)", required: true },
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    try {
      const filePath = String(input.path);
      const pattern = String(input.pattern);
      const content = await fs.readFile(filePath, "utf-8");
      const lines = content.split("\n");
      const regex = new RegExp(pattern, "gi");
      const matches: string[] = [];

      lines.forEach((line, idx) => {
        if (regex.test(line)) {
          matches.push(`Line ${idx + 1}: ${line.trim()}`);
          regex.lastIndex = 0;
        }
      });

      return {
        success: true,
        output: matches.length > 0
          ? `Found ${matches.length} matches:\n${matches.join("\n")}`
          : "No matches found",
      };
    } catch (error) {
      return { success: false, output: "", error: String(error) };
    }
  }
}

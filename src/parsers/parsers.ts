/**
 * Output Parsers
 * কাজ: LLM output কে structured format-এ রূপান্তর
 */

export interface ParseResult<T = unknown> {
  output: T;
  raw: string;
}

export abstract class BaseOutputParser<T = string> {
  abstract parse(text: string): Promise<ParseResult<T>>;
  abstract getFormatInstructions(): string;
}

export class StringOutputParser extends BaseOutputParser<string> {
  async parse(text: string): Promise<ParseResult<string>> {
    return { output: text.trim(), raw: text };
  }
  getFormatInstructions(): string { return "Return plain text."; }
}

export class JsonOutputParser extends BaseOutputParser<Record<string, unknown>> {
  async parse(text: string): Promise<ParseResult<Record<string, unknown>>> {
    const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    try {
      return { output: JSON.parse(cleaned), raw: text };
    } catch {
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (match) try { return { output: JSON.parse(match[0]), raw: text }; } catch { /* skip */ }
      throw new Error(`Cannot parse JSON from: ${cleaned.substring(0, 200)}`);
    }
  }
  getFormatInstructions(): string { return 'Respond with JSON: {"key": "value"}'; }
}

export class CommaSeparatedListParser extends BaseOutputParser<string[]> {
  async parse(text: string): Promise<ParseResult<string[]>> {
    return {
      output: text.split(",").map((s) => s.trim()).filter(Boolean),
      raw: text,
    };
  }
  getFormatInstructions(): string { return "item1, item2, item3"; }
}

export class BooleanOutputParser extends BaseOutputParser<boolean> {
  async parse(text: string): Promise<ParseResult<boolean>> {
    const lower = text.trim().toLowerCase();
    if (["true", "yes", "1", "correct"].some((w) => lower.includes(w)))
      return { output: true, raw: text };
    if (["false", "no", "0", "wrong"].some((w) => lower.includes(w)))
      return { output: false, raw: text };
    throw new Error(`Cannot parse boolean: ${text}`);
  }
  getFormatInstructions(): string { return "true or false"; }
}

export class NumberOutputParser extends BaseOutputParser<number> {
  async parse(text: string): Promise<ParseResult<number>> {
    const match = text.match(/-?\d+\.?\d*/);
    if (!match) throw new Error(`Cannot parse number: ${text}`);
    return { output: parseFloat(match[0]), raw: text };
  }
  getFormatInstructions(): string { return "42 or 3.14"; }
}

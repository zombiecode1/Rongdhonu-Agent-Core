/**
 * Memory System
 * কাজ: Conversation history সংরক্ষণ
 */

export interface MemoryMessage {
  role: "system" | "human" | "ai";
  content: string;
  timestamp: number;
}

export class BufferMemory {
  protected messages: MemoryMessage[] = [];
  private maxMessages: number;

  constructor(maxMessages: number = Infinity) {
    this.maxMessages = maxMessages;
  }

  addMessage(role: "system" | "human" | "ai", content: string): void {
    this.messages.push({ role, content, timestamp: Date.now() });
    while (this.messages.length > this.maxMessages) this.messages.shift();
  }

  addHumanMessage(content: string): void { this.addMessage("human", content); }
  addAIMessage(content: string): void { this.addMessage("ai", content); }

  getMessages(): MemoryMessage[] { return [...this.messages]; }

  getHistoryAsString(): string {
    return this.messages
      .map((m) => `${m.role === "human" ? "Human" : "AI"}: ${m.content}`)
      .join("\n");
  }

  clear(): void { this.messages = []; }
  getCount(): number { return this.messages.length; }
}

export class BufferWindowMemory extends BufferMemory {
  constructor(windowSize: number = 10) { super(windowSize); }
}

export class SummaryMemory {
  private summary = "";
  private recent: MemoryMessage[] = [];
  private maxRecent: number;

  constructor(maxRecent: number = 10) { this.maxRecent = maxRecent; }

  addMessage(role: "system" | "human" | "ai", content: string): void {
    this.recent.push({ role, content, timestamp: Date.now() });
    if (this.recent.length > this.maxRecent) this.recent.shift();
  }

  updateSummary(s: string): void { this.summary = s; }
  getSummary(): string { return this.summary; }

  getContext(): string {
    const recent = this.recent.map((m) => `${m.role}: ${m.content}`).join("\n");
    return this.summary ? `Summary: ${this.summary}\n\nRecent:\n${recent}` : recent;
  }

  clear(): void { this.summary = ""; this.recent = []; }
}

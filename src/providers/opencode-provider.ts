/**
 * OpenCode Provider
 * কাজ: OpenCode AI API কে LLM Provider interface দিয়ে connect করা
 */

import type {
  LLMProvider,
  LLMGenerateOptions,
  LLMGenerateResult,
  LLMStreamChunk,
  LLMProviderConfig,
} from "../llm-interface/provider";

export class OpenCodeProvider implements LLMProvider {
  readonly name = "opencode";
  readonly defaultModel: string;
  private config: LLMProviderConfig;

  constructor(config: LLMProviderConfig) {
    this.config = config;
    this.defaultModel = config.defaultModel;
  }

  async generate(
    prompt: string,
    options: LLMGenerateOptions = {}
  ): Promise<LLMGenerateResult> {
    const model = options.model || this.config.defaultModel;

    const response = await fetch(`${this.config.apiBase}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens,
        stop: options.stop,
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenCode API error ${response.status}: ${errorText.substring(0, 200)}`);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await response.json();
    const choice = data.choices?.[0];

    return {
      text: choice?.message?.content ?? "",
      usage: data.usage
        ? {
            promptTokens: data.usage.prompt_tokens ?? 0,
            completionTokens: data.usage.completion_tokens ?? 0,
            totalTokens: data.usage.total_tokens ?? 0,
          }
        : undefined,
      model: data.model ?? model,
      provider: this.name,
    };
  }

  async *stream(
    prompt: string,
    options: LLMGenerateOptions = {}
  ): AsyncGenerator<LLMStreamChunk> {
    const model = options.model || this.config.defaultModel;

    const response = await fetch(`${this.config.apiBase}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens,
        stream: true,
      }),
    });

    if (!response.ok) throw new Error(`OpenCode streaming error: ${response.status}`);

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n").filter((l) => l.startsWith("data: "));
      for (const line of lines) {
        const data = line.replace("data: ", "").trim();
        if (data === "[DONE]") break;
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const parsed: any = JSON.parse(data);
          const token = parsed.choices?.[0]?.delta?.content;
          if (token) yield { token, done: false };
        } catch {
          // skip invalid JSON
        }
      }
    }
    yield { token: "", done: true };
  }

  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.config.apiBase}/models`, {
        headers: { Authorization: `Bearer ${this.config.apiKey}` },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await response.json();
      return data.data?.map((m: { id: string }) => m.id) ?? [];
    } catch {
      return [this.config.defaultModel];
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.config.apiBase}/models`, {
        headers: { Authorization: `Bearer ${this.config.apiKey}` },
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  getConfig(): LLMProviderConfig {
    return { ...this.config };
  }
}

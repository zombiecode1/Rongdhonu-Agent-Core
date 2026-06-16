/**
 * Ollama Provider
 * কাজ: Ollama (local LLM) কে LLM Provider interface দিয়ে connect করা
 */

import type {
  LLMProvider,
  LLMGenerateOptions,
  LLMGenerateResult,
  LLMProviderConfig,
} from "../llm-interface/provider";

export interface OllamaProviderConfig extends LLMProviderConfig {
  embedBaseUrl?: string;
}

export class OllamaProvider implements LLMProvider {
  readonly name = "ollama";
  readonly defaultModel: string;
  private config: OllamaProviderConfig;

  constructor(config: OllamaProviderConfig) {
    this.config = config;
    this.defaultModel = config.defaultModel;
  }

  async generate(
    prompt: string,
    options: LLMGenerateOptions = {}
  ): Promise<LLMGenerateResult> {
    const model = options.model || this.config.defaultModel;

    const response = await fetch(`${this.config.apiBase}/api/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: {
          temperature: options.temperature ?? 0.7,
          num_predict: options.maxTokens,
          stop: options.stop,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Ollama API error ${response.status}: ${errorText.substring(0, 200)}`);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await response.json();

    return {
      text: data.response ?? "",
      usage: data.eval_count
        ? {
            promptTokens: data.prompt_eval_count ?? 0,
            completionTokens: data.eval_count ?? 0,
            totalTokens: (data.prompt_eval_count ?? 0) + (data.eval_count ?? 0),
          }
        : undefined,
      model: model,
      provider: this.name,
    };
  }

  async *stream(
    prompt: string,
    options: LLMGenerateOptions = {}
  ): AsyncGenerator<{ token: string; done: boolean }> {
    const model = options.model || this.config.defaultModel;

    const response = await fetch(`${this.config.apiBase}/api/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        prompt,
        stream: true,
        options: {
          temperature: options.temperature ?? 0.7,
          num_predict: options.maxTokens,
        },
      }),
    });

    if (!response.ok) throw new Error(`Ollama streaming error: ${response.status}`);

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n").filter((l) => l.trim());
      for (const line of lines) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const parsed: any = JSON.parse(line);
          yield { token: parsed.response ?? "", done: parsed.done ?? false };
          if (parsed.done) return;
        } catch {
          // skip invalid JSON
        }
      }
    }
  }

  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.config.apiBase}/api/tags`, {
        headers: { Authorization: `Bearer ${this.config.apiKey}` },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await response.json();
      return data.models?.map((m: { name: string }) => m.name) ?? [];
    } catch {
      return [this.config.defaultModel];
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.config.apiBase}/api/tags`, {
        headers: { Authorization: `Bearer ${this.config.apiKey}` },
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  getConfig(): OllamaProviderConfig {
    return { ...this.config };
  }
}

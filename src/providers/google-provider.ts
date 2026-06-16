/**
 * Google Gemini Provider
 * কাজ: Google Generative AI কে LLM Provider interface দিয়ে connect করা
 */

import type {
  LLMProvider,
  LLMGenerateOptions,
  LLMGenerateResult,
  LLMProviderConfig,
} from "../llm-interface/provider";

export class GoogleProvider implements LLMProvider {
  readonly name = "google";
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

    const response = await fetch(
      `${this.config.apiBase}/models/${model}:generateContent?key=${this.config.apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: options.temperature ?? 0.7,
            maxOutputTokens: options.maxTokens,
            stopSequences: options.stop,
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Google API error ${response.status}: ${errorText.substring(0, 200)}`);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

    return {
      text,
      usage: data.usageMetadata
        ? {
            promptTokens: data.usageMetadata.promptTokenCount ?? 0,
            completionTokens: data.usageMetadata.candidatesTokenCount ?? 0,
            totalTokens: data.usageMetadata.totalTokenCount ?? 0,
          }
        : undefined,
      model,
      provider: this.name,
    };
  }

  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(
        `${this.config.apiBase}/models?key=${this.config.apiKey}`
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data: any = await response.json();
      return data.models?.map((m: { name: string }) => m.name.replace("models/", "")) ?? [];
    } catch {
      return [this.config.defaultModel];
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(
        `${this.config.apiBase}/models?key=${this.config.apiKey}`,
        { signal: AbortSignal.timeout(5000) }
      );
      return response.ok;
    } catch {
      return false;
    }
  }

  getConfig(): LLMProviderConfig {
    return { ...this.config };
  }
}

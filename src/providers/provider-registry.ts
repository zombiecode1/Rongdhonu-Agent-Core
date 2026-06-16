/**
 * Provider Registry - সব provider register ও manage করে
 */

import type { LLMProvider, LLMGenerateOptions, LLMGenerateResult } from "../llm-interface/provider";

export class ProviderRegistry {
  private providers: Map<string, { provider: LLMProvider; priority: number }> = new Map();

  register(provider: LLMProvider, priority: number = 0): void {
    this.providers.set(provider.name, { provider, priority });
  }

  get(name: string): LLMProvider | undefined {
    return this.providers.get(name)?.provider;
  }

  list(): string[] {
    return Array.from(this.providers.entries())
      .sort(([, a], [, b]) => b.priority - a.priority)
      .map(([name]) => name);
  }

  async generate(
    prompt: string,
    options: LLMGenerateOptions & { provider?: string } = {}
  ): Promise<LLMGenerateResult> {
    const { provider: providerName, ...llmOptions } = options;

    // Specific provider requested
    if (providerName) {
      const provider = this.providers.get(providerName)?.provider;
      if (!provider) throw new Error(`Provider "${providerName}" not found. Available: ${this.list().join(", ")}`);
      return provider.generate(prompt, llmOptions);
    }

    // Try providers by priority
    const sorted = Array.from(this.providers.entries()).sort(
      ([, a], [, b]) => b.priority - a.priority
    );

    const errors: string[] = [];
    for (const [, { provider }] of sorted) {
      try {
        return await provider.generate(prompt, llmOptions);
      } catch (error) {
        errors.push(`${provider.name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    throw new Error(`All providers failed:\n${errors.join("\n")}`);
  }

  async healthCheckAll(): Promise<Record<string, boolean>> {
    const results: Record<string, boolean> = {};
    for (const [name, { provider }] of this.providers) {
      try {
        results[name] = provider.healthCheck ? await provider.healthCheck() : true;
      } catch {
        results[name] = false;
      }
    }
    return results;
  }
}

/**
 * LLM Provider Interface
 * কাজ: Server এবং Provider এর মধ্যে চুক্তি (contract)
 * Server এই interface দিয়ে provider কল করবে, provider implement করবে
 */

export interface LLMGenerateOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  stop?: string[];
  stream?: boolean;
}

export interface LLMGenerateResult {
  text: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  model?: string;
  provider?: string;
}

export interface LLMStreamChunk {
  token: string;
  done: boolean;
}

export interface LLMProviderConfig {
  name: string;
  apiBase: string;
  apiKey: string;
  defaultModel: string;
  models?: Record<string, string>;
}

/**
 * LLM Provider Interface - প্রতিটি provider implement করবে
 */
export interface LLMProvider {
  readonly name: string;
  readonly defaultModel: string;

  generate(prompt: string, options?: LLMGenerateOptions): Promise<LLMGenerateResult>;

  stream?(prompt: string, options?: LLMGenerateOptions): AsyncGenerator<LLMStreamChunk>;

  listModels?(): Promise<string[]>;

  healthCheck?(): Promise<boolean>;
}

/**
 * LLM Router - একাধিক provider manage করে
 */
export interface LLMRouter {
  addProvider(provider: LLMProvider, priority?: number): void;
  generate(prompt: string, options?: LLMGenerateOptions & { provider?: string }): Promise<LLMGenerateResult>;
  getProvider(name: string): LLMProvider | undefined;
  listProviders(): string[];
}

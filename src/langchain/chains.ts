/**
 * ZombieCoder — Chain Interfaces
 *
 * Chain হলো multiple steps একসাথে execute করার system।
 * LangChain pattern অনুসারে chains composable।
 *
 * Types:
 * - SimpleChain → linear steps
 * - SequentialChain → multiple chains in sequence
 * - ParallelChain → multiple chains in parallel
 * - ConditionalChain → branch based on condition
 */

// ============================================================
// Chain Input/Output
// ============================================================
export interface ChainInput {
  /** Input variables */
  variables: Record<string, unknown>;
  /** Verbose mode */
  verbose?: boolean;
  /** Callbacks */
  callbacks?: ChainCallback[];
}

export interface ChainOutput {
  /** Output values */
  values: Record<string, unknown>;
  /** Execution metadata */
  metadata: {
    chainName: string;
    steps: number;
    durationMs: number;
    tokenUsage?: {
      prompt: number;
      completion: number;
      total: number;
    };
  };
}

// ============================================================
// Chain Callback
// ============================================================
export interface ChainCallback {
  onChainStart?: (name: string, input: ChainInput) => void;
  onChainEnd?: (name: string, output: ChainOutput) => void;
  onChainError?: (name: string, error: Error) => void;
  onStepStart?: (step: number, name: string) => void;
  onStepEnd?: (step: number, name: string, output: unknown) => void;
}

// ============================================================
// Base Chain Interface
// ============================================================
export interface IChain {
  /** Chain name */
  readonly name: string;

  /**
   * Chain execute করো
   */
  run(input: ChainInput): Promise<ChainOutput>;

  /**
   * Chain inputs list করো
   */
  inputKeys(): string[];

  /**
   * Chain outputs list করো
   */
  outputKeys(): string[];
}

// ============================================================
// Sequential Chain Interface
// ============================================================
export interface ISequentialChain extends IChain {
  /** Chains in sequence */
  readonly chains: IChain[];
}

// ============================================================
// Parallel Chain Interface
// ============================================================
export interface IParallelChain extends IChain {
  /** Chains to run in parallel */
  readonly chains: IChain[];
}

// ============================================================
// Conditional Chain Interface
// ============================================================
export interface IConditionalChain extends IChain {
  /** Condition function */
  condition: (input: Record<string, unknown>) => string;
  /** Chain map (condition result → chain) */
  chainMap: Record<string, IChain>;
}

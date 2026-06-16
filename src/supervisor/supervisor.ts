/**
 * Multi-Agent Supervisor
 * কাজ: Multiple agents কে coordinate করা
 */

import { AgentExecutor, AgentConfig } from "../agent/agent-executor";
import { ToolRegistry } from "../tools/tool-registry";
import type { LLMProvider } from "../llm-interface/provider";

export interface SubAgentConfig extends AgentConfig {
  description: string;
}

export class SupervisorAgent {
  private agents: Map<string, AgentExecutor> = new Map();
  private agentDescriptions: Array<{ name: string; description: string }> = [];

  registerAgent(config: SubAgentConfig): void {
    const executor = new AgentExecutor(config);
    this.agents.set(config.name, executor);
    this.agentDescriptions.push({ name: config.name, description: config.description });
  }

  async run(
    provider: LLMProvider,
    input: string,
    maxRounds: number = 5
  ): Promise<{ output: string; history: Array<{ agent: string; output: string }> }> {
    const history: Array<{ agent: string; output: string }> = [];
    let currentInput = input;

    for (let round = 0; round < maxRounds; round++) {
      const decision = await this.decideNextAgent(provider, currentInput);

      if (decision.nextAgent === "FINISH") {
        return { output: decision.reason, history };
      }

      const agent = this.agents.get(decision.nextAgent);
      if (!agent) return { output: `Agent "${decision.nextAgent}" not found`, history };

      const { output } = await agent.run(provider, decision.input);
      history.push({ agent: decision.nextAgent, output });

      currentInput = `Previous agent output:\n${output}\n\nOriginal: ${input}`;
    }

    return { output: history[history.length - 1]?.output ?? "No response", history };
  }

  listAgents(): string[] { return Array.from(this.agents.keys()); }

  private async decideNextAgent(
    provider: LLMProvider,
    input: string
  ): Promise<{ nextAgent: string; reason: string; input: string }> {
    const agentList = this.agentDescriptions
      .map((a) => `- ${a.name}: ${a.description}`)
      .join("\n");

    const prompt = `You are a supervisor. Available agents:
${agentList}
- FINISH: Task complete

Decide next agent. Respond EXACTLY:
AGENT: <name>
REASON: <why>
INPUT: <message for agent>

Or FINISH:
AGENT: FINISH
REASON: <why done>
INPUT: <final answer>`;

    const response = await provider.generate(`${prompt}\n\nInput: ${input}`);
    const agentMatch = response.text.match(/AGENT:\s*(\w+)/);
    const reasonMatch = response.text.match(/REASON:\s*(.*)/);
    const inputMatch = response.text.match(/INPUT:\s*([\s\S]*)/);

    return {
      nextAgent: agentMatch?.[1] ?? "FINISH",
      reason: reasonMatch?.[1] ?? "Done",
      input: inputMatch?.[1]?.trim() ?? input,
    };
  }
}

import Anthropic from "@anthropic-ai/sdk";
import { AGENT_DEFINITIONS } from "./agents.generated.ts";
import type { AgentCaller, AgentReply } from "./types.ts";

/** Maps the model alias in each .claude/agents file to a Claude API model ID. */
const MODEL_IDS: Record<string, string> = {
  opus: "claude-opus-5-5",
  sonnet: "claude-sonnet-5-5",
  haiku: "claude-haiku-5-5",
};

export function modelFor(agentName: string): string {
  const def = AGENT_DEFINITIONS[agentName];
  if (!def) throw new Error(`Unknown agent: ${agentName}`);
  return MODEL_IDS[def.model] ?? def.model;
}

/**
 * Appended to every agent's own instructions. The agent files were written for
 * Claude Code; this tells each agent how the web app runs the team.
 */
const APP_CONTEXT = `
## Running inside the TripCouncil web app
- You are one of 8 agents in TripCouncil. A coordinator runs the team in rounds and delivers messages between agents.
- You cannot message teammates directly. To send a teammate a message, end your answer with a "## Handoffs" section: one bullet per recipient, written exactly as \`- **agent-name:** message\` using the agent names listed in your instructions. The coordinator delivers them.
- Where your instructions say WebSearch or WebFetch, use the web_search and web_fetch tools. Prefer official government sources. If a fetch fails, rely on search results and say so.
- The traveler is not available to answer questions during the run. Never ask them questions: state your assumptions and continue.
- Be concise: plain Markdown, at most about 450 words unless the coordinator asks for more. Put any "last verified" dates next to the facts they cover.
`.trim();

const SPECIALIST_TOOLS: Anthropic.Beta.Messages.BetaToolUnion[] = [
  { type: "web_search_20260318", name: "web_search", max_uses: 6 },
  { type: "web_fetch_20260318", name: "web_fetch", max_uses: 3 },
];

export function createClaudeCaller(client = new Anthropic()): AgentCaller {
  // Refusal fallbacks are a beta feature. If the API rejects them for this account,
  // keep working without them rather than failing every agent.
  let useFallbacks = true;

  return async (agentName, userMessage) => {
    const def = AGENT_DEFINITIONS[agentName];
    if (!def) throw new Error(`Unknown agent: ${agentName}`);
    const isLead = agentName === "itinerary-architect";
    const model = modelFor(agentName);

    const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: userMessage }];

    // A server-tool turn (web search / fetch) can stop with "pause_turn"; send it back to continue.
    for (let attempt = 0; attempt < 5; attempt++) {
      const params: Anthropic.Beta.Messages.MessageCreateParamsStreaming = {
        model,
        max_tokens: isLead ? 32000 : 16000,
        stream: true,
        thinking: { type: "adaptive" },
        output_config: { effort: isLead ? "high" : "medium" },
        system: [{ type: "text", text: `${def.prompt}\n\n${APP_CONTEXT}`, cache_control: { type: "ephemeral" } }],
        // The lead writes from the specialists' sourced reports and does not browse.
        tools: isLead ? undefined : SPECIALIST_TOOLS,
        messages,
      };
      let message: Anthropic.Beta.Messages.BetaMessage;
      try {
        message = await client.beta.messages
          // Lets the API retry on another model if this one declines a request.
          .stream(useFallbacks ? { ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : params)
          .finalMessage();
      } catch (err) {
        if (useFallbacks && err instanceof Anthropic.BadRequestError && /fallback/i.test(err.message)) {
          useFallbacks = false;
          attempt--;
          continue;
        }
        throw err;
      }

      if (message.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: message.content });
        continue;
      }
      if (message.stop_reason === "refusal") {
        throw new Error(`${agentName} declined this request.`);
      }

      const text = message.content
        .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("")
        .trim();
      if (!text) throw new Error(`${agentName} returned no text (stop reason: ${message.stop_reason}).`);
      const suffix = message.stop_reason === "max_tokens" ? "\n\n_(This report was cut off at the length limit.)_" : "";
      return { text: text + suffix, model: message.model } satisfies AgentReply;
    }
    throw new Error(`${agentName} kept pausing and did not finish.`);
  };
}

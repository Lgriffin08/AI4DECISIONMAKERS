export interface AgentDefinition {
  name: string;
  description: string;
  /** Alias from the agent file: "opus", "sonnet", "haiku", or a full model ID. */
  model: string;
  color: string;
  prompt: string;
}

export interface TravelerProfile {
  /** Free-text trip request in the traveler's own words. */
  request: string;
  passports: string;
  departureCity: string;
  when: string;
  nights: string;
  party: string;
  budget: string;
  interests: string;
  /** Health, medications, mobility, diet, identity factors relevant to safety. */
  constraints: string;
}

export type AgentStatus = "waiting" | "working" | "done" | "failed";

export type RunEvent =
  | { type: "status"; at: string; agent: string; status: AgentStatus; note?: string }
  | { type: "round"; at: string; round: number; title: string; detail: string }
  | { type: "report"; at: string; agent: string; round: number; text: string }
  | { type: "handoff"; at: string; from: string; to: string; text: string }
  | { type: "plan"; at: string; text: string }
  | { type: "error"; at: string; message: string };

export type RunState = {
  id: string;
  status: "queued" | "running" | "done" | "failed";
  demo: boolean;
  createdAt: string;
  updatedAt: string;
  events: RunEvent[];
};

/** What one agent call returns. */
export interface AgentReply {
  text: string;
  /** The model that actually answered (differs from the requested one after a fallback). */
  model: string;
}

/** Calls one agent with a user message. Swappable so tests and demo mode need no API key. */
export type AgentCaller = (agentName: string, userMessage: string) => Promise<AgentReply>;

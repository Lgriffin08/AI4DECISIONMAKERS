import assert from "node:assert/strict";
import { test } from "node:test";
import { createDemoCaller } from "../src/demo.ts";
import { TEAM } from "../src/orchestrator.ts";
import { parseProfile, ProfileError } from "../src/profile.ts";
import { executeRun, memoryStore } from "../src/runs.ts";
import type { AgentCaller } from "../src/types.ts";

const profile = parseProfile({ request: "Two weeks of beaches and food", passports: "US" });
const ID = "6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f";

test("a demo run goes through every round, delivers handoffs and ends with a plan", async () => {
  const calls: { agent: string; message: string }[] = [];
  const demo = createDemoCaller(0);
  const caller: AgentCaller = async (agent, message) => {
    calls.push({ agent, message });
    return demo(agent, message);
  };
  const store = memoryStore();
  const state = await executeRun({ id: ID, profile, caller, store, demo: true });

  assert.equal(state.status, "done");
  assert.deepEqual((await store.get(ID))?.status, "done");
  const rounds = state.events.filter((e) => e.type === "round").map((e) => (e.type === "round" ? e.round : 0));
  assert.deepEqual(rounds, [1, 2, 3, 4, 5, 6]);
  assert.ok(state.events.some((e) => e.type === "plan"));
  for (const agent of TEAM) assert.ok(calls.some((c) => c.agent === agent), `${agent} was consulted`);

  // Safety and Local Laws messaged each other in round 1, so both reply in round 2.
  const round2 = calls.filter((c) => c.message.includes("Round 2."));
  assert.deepEqual(round2.map((c) => c.agent).sort(), ["local-laws-advisor", "safety-risk-analyst"]);
  assert.match(round2.find((c) => c.agent === "safety-risk-analyst")!.message, /From local-laws-advisor:/);

  // Safety's round 1 message to Destination is delivered in round 3.
  const dest = calls.find((c) => c.agent === "destination-specialist")!;
  assert.match(dest.message, /From safety-risk-analyst: Drop or replace/);

  // The lead gets the message log.
  const lead = calls.find((c) => c.agent === "itinerary-architect")!;
  assert.match(lead.message, /<message_log>[\s\S]*safety-risk-analyst → destination-specialist/);
});

test("a failing specialist does not stop the run", async () => {
  const demo = createDemoCaller(0);
  const caller: AgentCaller = async (agent, message) => {
    if (agent === "budget-analyst") throw new Error("rate limited");
    return demo(agent, message);
  };
  const state = await executeRun({ id: ID, profile, caller, store: memoryStore(), demo: true });
  assert.equal(state.status, "done");
  assert.ok(state.events.some((e) => e.type === "status" && e.agent === "budget-analyst" && e.status === "failed"));
});

test("a failing lead fails the run with a message", async () => {
  const demo = createDemoCaller(0);
  const caller: AgentCaller = async (agent, message) => {
    if (agent === "itinerary-architect") throw new Error("overloaded");
    return demo(agent, message);
  };
  const state = await executeRun({ id: ID, profile, caller, store: memoryStore(), demo: true });
  assert.equal(state.status, "failed");
  assert.ok(state.events.some((e) => e.type === "error" && e.message === "overloaded"));
});

test("profile validation rejects missing and oversized fields", () => {
  assert.throws(() => parseProfile({ passports: "US" }), ProfileError);
  assert.throws(() => parseProfile({ request: "x", passports: "US", budget: "y".repeat(500) }), ProfileError);
  assert.throws(() => parseProfile({ request: "x", passports: 5 }), ProfileError);
});

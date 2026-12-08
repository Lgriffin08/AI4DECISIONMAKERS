import { runCouncil } from "./orchestrator.ts";
import type { AgentCaller, RunEvent, RunState, TravelerProfile } from "./types.ts";

/** Where run progress is kept: Netlify Blobs in production, a Map in local dev and tests. */
export interface RunStore {
  get(id: string): Promise<RunState | null>;
  set(id: string, state: RunState): Promise<void>;
}

export const RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function memoryStore(): RunStore {
  const map = new Map<string, RunState>();
  return {
    async get(id) {
      const s = map.get(id);
      return s ? structuredClone(s) : null;
    },
    async set(id, state) {
      map.set(id, structuredClone(state));
    },
  };
}

/** Runs the council for one request and records every event in the store. */
export async function executeRun(opts: {
  id: string;
  profile: TravelerProfile;
  caller: AgentCaller;
  store: RunStore;
  demo: boolean;
}): Promise<RunState> {
  const now = () => new Date().toISOString();
  const state: RunState = { id: opts.id, status: "running", demo: opts.demo, createdAt: now(), updatedAt: now(), events: [] };
  await opts.store.set(opts.id, state);

  // Writes are chained so events land in order even when agents finish together.
  let chain = Promise.resolve();
  const save = () => {
    state.updatedAt = now();
    const snapshot = structuredClone(state);
    chain = chain.then(() => opts.store.set(opts.id, snapshot));
    return chain;
  };
  const emit = (event: Omit<RunEvent, "at">) => {
    state.events.push({ ...event, at: now() } as RunEvent);
    return save();
  };

  try {
    await runCouncil(opts.profile, opts.caller, emit as Parameters<typeof runCouncil>[2], now().slice(0, 10));
    state.status = "done";
  } catch (err) {
    state.status = "failed";
    state.events.push({ type: "error", at: now(), message: err instanceof Error ? err.message : String(err) });
  }
  await save();
  return state;
}

import { getStore } from "@netlify/blobs";
import type { RunStore } from "./runs.ts";
import type { RunState } from "./types.ts";

/** Run progress kept in Netlify Blobs (no setup needed on a Netlify site). */
export function netlifyStore(): RunStore {
  const store = getStore({ name: "trip-runs", consistency: "strong" });
  return {
    async get(id) {
      return ((await store.get(id, { type: "json" })) as RunState | null) ?? null;
    },
    async set(id, state) {
      await store.setJSON(id, state);
    },
  };
}

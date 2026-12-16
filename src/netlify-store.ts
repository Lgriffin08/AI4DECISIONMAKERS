import { getStore } from "@netlify/blobs";
import type { UsageStore } from "./auth.ts";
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

/** Per-person daily run counts for the sign-in limit. */
export function netlifyUsage(): UsageStore {
  const store = getStore({ name: "trip-usage", consistency: "strong" });
  return {
    async get(key) {
      const value = (await store.get(key, { type: "json" })) as { count?: number } | null;
      return value?.count ?? 0;
    },
    async set(key, count) {
      await store.setJSON(key, { count });
    },
  };
}

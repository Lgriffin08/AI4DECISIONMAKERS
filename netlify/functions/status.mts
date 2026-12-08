import type { Config } from "@netlify/functions";
import { netlifyStore } from "../../src/netlify-store.ts";
import { RUN_ID } from "../../src/runs.ts";

// Returns a run's progress. `since` skips events the page already has.
export default async (req: Request) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  if (!RUN_ID.test(id)) return Response.json({ error: "Bad run id" }, { status: 400 });
  const state = await netlifyStore().get(id);
  if (!state) return Response.json({ status: "queued", events: [], total: 0 }, { headers: { "cache-control": "no-store" } });
  const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
  return Response.json(
    { status: state.status, demo: state.demo, events: state.events.slice(since), total: state.events.length },
    { headers: { "cache-control": "no-store" } },
  );
};

export const config: Config = { path: "/api/status", method: "GET" };

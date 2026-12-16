import type { Config } from "@netlify/functions";
import { createClaudeCaller } from "../../src/claude.ts";
import { createDemoCaller } from "../../src/demo.ts";
import { authConfigFrom, checkLiveAccess } from "../../src/auth.ts";
import { netlifyStore, netlifyUsage } from "../../src/netlify-store.ts";
import { parseProfile, ProfileError } from "../../src/profile.ts";
import { executeRun, RUN_ID } from "../../src/runs.ts";
import type { RunState } from "../../src/types.ts";

// Background function: Netlify answers the browser right away (202) and lets this
// run for up to 15 minutes. Progress goes to Netlify Blobs; the page reads /api/status.
export default async (req: Request) => {
  const store = netlifyStore();
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return;
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (!RUN_ID.test(id) || (await store.get(id))) return;

  const demo = body.demo === true;
  const fail = async (message: string) => {
    const now = new Date().toISOString();
    const state: RunState = { id, status: "failed", demo, createdAt: now, updatedAt: now, events: [{ type: "error", at: now, message }] };
    await store.set(id, state);
  };

  let profile;
  try {
    profile = parseProfile(body.profile);
  } catch (err) {
    return fail(err instanceof ProfileError ? err.message : "The trip details could not be read.");
  }

  if (!demo) {
    const accessCode = Netlify.env.get("ACCESS_CODE");
    if (accessCode && body.accessCode !== accessCode) return fail("The access code is missing or wrong.");
    if (!Netlify.env.get("ANTHROPIC_API_KEY")) {
      return fail("This site has no ANTHROPIC_API_KEY set yet. Add it in Netlify's environment variables, or try demo mode.");
    }
    const auth = authConfigFrom((name) => Netlify.env.get(name));
    if (auth) {
      const denied = await checkLiveAccess({ cfg: auth, token: body.token, usage: netlifyUsage() });
      if (denied) return fail(denied);
    }
  }

  await executeRun({ id, profile, store, demo, caller: demo ? createDemoCaller() : createClaudeCaller() });
};

export const config: Config = {
  path: "/api/plan",
  method: "POST",
  background: true,
  rateLimit: { windowSize: 60, windowLimit: 3, aggregateBy: ["ip", "domain"] },
};

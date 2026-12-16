import type { Config } from "@netlify/functions";
import { authConfigFrom, publicAuthSettings } from "../../src/auth.ts";

// Tells the page whether real runs are available, whether an access code is required,
// and (when Google sign-in is on) the public Supabase settings the page signs in with.
export default async () =>
  Response.json(
    {
      liveAvailable: Boolean(Netlify.env.get("ANTHROPIC_API_KEY")),
      accessCodeRequired: Boolean(Netlify.env.get("ACCESS_CODE")),
      ...publicAuthSettings(authConfigFrom((name) => Netlify.env.get(name))),
    },
    { headers: { "cache-control": "no-store" } },
  );

export const config: Config = { path: "/api/settings", method: "GET" };

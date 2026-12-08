import type { Config } from "@netlify/functions";

// Tells the page whether real runs are available and whether an access code is required.
export default async () =>
  Response.json(
    { liveAvailable: Boolean(Netlify.env.get("ANTHROPIC_API_KEY")), accessCodeRequired: Boolean(Netlify.env.get("ACCESS_CODE")) },
    { headers: { "cache-control": "no-store" } },
  );

export const config: Config = { path: "/api/settings", method: "GET" };

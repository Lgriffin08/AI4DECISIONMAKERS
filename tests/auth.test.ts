import assert from "node:assert/strict";
import { test } from "node:test";
import { authConfigFrom, checkLiveAccess, memoryUsage, publicAuthSettings, verifyUser } from "../src/auth.ts";

const env = (vars: Record<string, string>) => (name: string) => vars[name];
const cfg = authConfigFrom(env({ SUPABASE_URL: "https://abc.supabase.co/", SUPABASE_ANON_KEY: "anon-key" }))!;
const TOKEN = "header.payload.signature-long-enough";

/** A fake Supabase /auth/v1/user endpoint that knows one token. */
const fakeSupabase = (email = "Traveler@Example.com"): typeof fetch =>
  (async (url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    assert.equal(url, "https://abc.supabase.co/auth/v1/user");
    assert.equal(headers.get("apikey"), "anon-key");
    if (headers.get("authorization") !== `Bearer ${TOKEN}`) return new Response("{}", { status: 401 });
    return Response.json({ id: "user-1", email });
  }) as typeof fetch;

test("sign-in stays off until both Supabase settings are present", () => {
  assert.equal(authConfigFrom(env({ SUPABASE_URL: "https://abc.supabase.co" })), null);
  assert.deepEqual(publicAuthSettings(null), { auth: null });
  assert.equal(cfg.url, "https://abc.supabase.co");
  assert.equal(cfg.dailyLimit, 3);
  assert.deepEqual(publicAuthSettings(cfg), { auth: { url: "https://abc.supabase.co", anonKey: "anon-key" }, dailyLimit: 3 });
});

test("reads the allow list and daily limit", () => {
  const c = authConfigFrom(env({ SUPABASE_URL: "u", SUPABASE_ANON_KEY: "k", ALLOWED_EMAILS: "A@x.com, b@y.com", DAILY_RUN_LIMIT: "5" }))!;
  assert.deepEqual(c.allowedEmails, ["a@x.com", "b@y.com"]);
  assert.equal(c.dailyLimit, 5);
});

test("verifyUser accepts a valid token and rejects bad ones", async () => {
  assert.deepEqual(await verifyUser(cfg, TOKEN, fakeSupabase()), { id: "user-1", email: "traveler@example.com" });
  assert.equal(await verifyUser(cfg, "someone-elses.forged.token-xyz", fakeSupabase()), null);
  assert.equal(await verifyUser(cfg, undefined, fakeSupabase()), null);
});

test("live runs need a sign-in, respect the allow list and the daily limit", async () => {
  const usage = memoryUsage();
  const now = new Date("2026-12-16T10:00:00Z");
  const run = (token: unknown, c = cfg, at = now) => checkLiveAccess({ cfg: c, token, usage, now: at, fetchImpl: fakeSupabase() });

  assert.match((await run(undefined))!, /sign in with Google/);
  assert.equal(await run(TOKEN), null);
  assert.equal(await run(TOKEN), null);
  assert.equal(await run(TOKEN), null);
  assert.match((await run(TOKEN))!, /all 3 real research trips/);
  assert.equal(await run(TOKEN, cfg, new Date("2026-12-17T01:00:00Z")), null, "a new day resets the count");

  const inviteOnly = { ...cfg, allowedEmails: ["friend@example.com"] };
  assert.match((await run(TOKEN, inviteOnly))!, /invite-only/);
});

// Local stand-in for Netlify: serves public/ and the three /api endpoints in one process.
// Run: npm run dev   (real research runs need ANTHROPIC_API_KEY; demo mode works without it)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { createClaudeCaller } from "../src/claude.ts";
import { authConfigFrom, checkLiveAccess, memoryUsage, publicAuthSettings } from "../src/auth.ts";
import { createDemoCaller } from "../src/demo.ts";
import { parseProfile, ProfileError } from "../src/profile.ts";
import { executeRun, memoryStore, RUN_ID } from "../src/runs.ts";

const PORT = Number(process.env.PORT ?? 8888);
const ROOT = join(process.cwd(), "public");
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};
const store = memoryStore();
const live = Boolean(process.env.ANTHROPIC_API_KEY);
const auth = authConfigFrom((name) => process.env[name]);
const usage = memoryUsage();
const demoDelay = Number(process.env.DEMO_DELAY_MS ?? 1200);

const json = (res: import("node:http").ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  try {
    if (url.pathname === "/api/settings") return json(res, 200, { liveAvailable: live, accessCodeRequired: false, ...publicAuthSettings(auth) });

    if (url.pathname === "/api/status") {
      const id = url.searchParams.get("id") ?? "";
      if (!RUN_ID.test(id)) return json(res, 400, { error: "Bad run id" });
      const s = await store.get(id);
      if (!s) return json(res, 200, { status: "queued", events: [], total: 0 });
      const since = Number(url.searchParams.get("since")) || 0;
      return json(res, 200, { status: s.status, demo: s.demo, events: s.events.slice(since), total: s.events.length });
    }

    if (url.pathname === "/api/plan" && req.method === "POST") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      if (!RUN_ID.test(body.id) || (await store.get(body.id))) return json(res, 400, { error: "Bad or duplicate run id" });
      const demo = body.demo === true || !live;
      let profile;
      try {
        profile = parseProfile(body.profile);
      } catch (err) {
        return json(res, 400, { error: err instanceof ProfileError ? err.message : "Bad profile" });
      }
      if (!demo && auth) {
        const denied = await checkLiveAccess({ cfg: auth, token: body.token, usage });
        if (denied) return json(res, 403, { error: denied });
      }
      // Like a Netlify background function: answer now, keep working.
      void executeRun({ id: body.id, profile, store, demo, caller: demo ? createDemoCaller(demoDelay) : createClaudeCaller() });
      return json(res, 202, { id: body.id });
    }

    const path = normalize(join(ROOT, url.pathname === "/" ? "index.html" : url.pathname));
    if (!path.startsWith(ROOT)) return json(res, 403, { error: "Forbidden" });
    const data = await readFile(path);
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
    res.end(data);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return json(res, 404, { error: "Not found" });
    console.error(err);
    json(res, 500, { error: "Server error" });
  }
}).listen(PORT, () => console.log(`TripCouncil on http://localhost:${PORT} (${live ? "real research available" : "demo mode only: no ANTHROPIC_API_KEY"})`));

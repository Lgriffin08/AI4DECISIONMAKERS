# TripCouncil

A travel planner where eight Claude specialist agents research a trip, message each other, settle their disagreements, and hand you one plan. You watch the whole conversation happen in the "council room".

| Agent | Job |
|---|---|
| Itinerary Architect (lead) | Settles disagreements and writes the final plan |
| Visa & Immigration | Entry rules for the traveler's passport |
| Safety & Risk | Official advisories, crime, hazards, traveler-specific risk |
| Local Laws | Medication, drones, behavior, LGBTQ+, customs laws |
| Destination | Where to go, in what order, when |
| Accommodation | Where to stay, check-in rules |
| Transportation | Flights, transfers, timing |
| Budget | Costs, money, tipping, cuts |

Each agent is defined once, in `.claude/agents/*.md`. The same files power the agents in Claude Code and in the web app: `npm run build` turns them into `src/agents.generated.ts`.

## How a run works

1. **Can this trip happen?** Visa, Safety and Local Laws check every destination in parallel.
2. **Cross-check.** Those three reply to each other's messages and revise their ratings.
3. **Route.** Destination proposes the route around any blockers.
4. **Stays and transport.** Accommodation and Transportation work in parallel.
5. **Budget check.** Budget prices everything and proposes cuts.
6. **Final plan.** The Itinerary Architect resolves conflicts and writes the plan, including a "Team Debate" section.

Each specialist ends its report with handoffs, which are messages to named teammates. The app delivers each one in the next round that teammate takes part in, and shows every message in the council room.

The specialists use Claude's web search and web fetch tools. The models are taken from each agent file: the lead runs on `claude-opus-5-5` and the specialists on `claude-sonnet-5-5`. A refusal fallback is enabled (server-side `fallbacks: "default"`), so if a model declines a request, the API retries it on another model.

## Run it locally

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:8888. Without an API key only demo mode works (sample text, free). For real research, set a key first:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

Tests:

```bash
npm test
```

## Deploy to Netlify

1. In Netlify, choose **Add new site → Import an existing project** and pick this GitHub repository, branch `main`. The build settings come from `netlify.toml` (build command `npm run build`, publish folder `public`).
2. In **Site configuration → Environment variables**, add `ANTHROPIC_API_KEY` with your key from https://platform.claude.com. Give it the **Functions** scope.
3. Optional, but recommended for a public site: add `ACCESS_CODE`. Real research runs then need that code, so strangers can't spend your API credit. Demo mode stays open to everyone.
4. Deploy. The site shows "Real research" as soon as the key is set.

Notes:
- **Run time:** a real run takes about 5–8 minutes. It uses a Netlify **background function** (up to 15 minutes), stores progress in **Netlify Blobs**, and the page checks for updates every few seconds. Check that your Netlify plan includes background functions.
- **Rate limit:** `/api/plan` allows 3 runs per minute per visitor.
- **Cost:** each real run makes about 10 Claude calls plus web searches. Watch your usage in the Claude Console for the first few runs to learn the real cost per trip.

## Google sign-in (optional)

When `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set in Netlify, real research runs need a Google sign-in. Demo flights stay open to everyone. Signed-in travelers get a **My trips** menu that lists every trip they started, on any device.

| Netlify variable | What it does |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL, e.g. `https://abcd.supabase.co` |
| `SUPABASE_ANON_KEY` | The project's publishable (anon) key. It's public by design; row-level security protects the data |
| `DAILY_RUN_LIMIT` | Optional. Real research trips per person per day (UTC). Default 3 |
| `ALLOWED_EMAILS` | Optional. Comma-separated Google emails. If set, only these people can run real research |

One-time setup:
1. **Supabase:** create a project and run `supabase/migrations/20261216000000_trips.sql` (the `trips` table with row-level security).
2. **Google Cloud Console:** under APIs & Services, set up the OAuth consent screen, then create an **OAuth client ID** of type *Web application*. Add `https://<your-project>.supabase.co/auth/v1/callback` as an authorized redirect URI.
3. **Supabase → Authentication → Sign In / Providers → Google:** turn it on and paste the client ID and secret.
4. **Supabase → Authentication → URL Configuration:** set the Site URL to your Netlify address and add `https://<your-site>.netlify.app/**` (and `http://localhost:8888/**` for local dev) to the redirect URLs.
5. **Netlify:** add the variables above and redeploy.

How it's checked: the page sends the Supabase access token with each real run, and the background function confirms it with Supabase before it calls Claude. Daily counts live in the `trip-usage` Netlify Blobs store. `ACCESS_CODE` still applies if set; with sign-in on, you can remove it.

## Install it as an app

TripCouncil is a Progressive Web App, so people can install it from the website. There's no app store involved.
- **Chrome or Edge (Windows, Mac, Android):** tap **📲 Install app** in the top bar, or the install icon in the address bar.
- **iPhone or iPad:** in Safari, tap **Share**, then **Add to Home Screen**. The Install app button shows these steps.

The installed app opens full screen with the suitcase icon. Without a connection it shows a friendly offline page. The service worker (`public/sw.js`) caches only the app shell, never `/api/` responses. To ship a big change to the shell, bump `VERSION` in `sw.js`. The icon artwork is `scripts/icon.svg`, and the PNGs live in `public/icons/`.

## Project layout

```
.claude/agents/        The 8 agent definitions (shared with Claude Code)
src/orchestrator.ts    The rounds and handoff delivery
src/claude.ts          Claude API calls (web tools, fallbacks, pause handling)
src/handoffs.ts        Reads each agent's "Handoffs" section
src/demo.ts            Sample replies for demo mode
src/runs.ts            Runs a council and records its events
netlify/functions/     /api/plan (background), /api/status, /api/settings
public/                The web page
scripts/               Build steps and the local dev server
tests/                 Unit tests (node --test)
```

TripCouncil gives general travel information, not legal, immigration or medical advice.

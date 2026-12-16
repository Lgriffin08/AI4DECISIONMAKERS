# AI4DECISIONMAKERS: TripCouncil travel agent team

This project contains a team of 8 travel specialist agents in `.claude/agents/`.

| Agent | Role |
|---|---|
| `itinerary-architect` | Lead and coordinator. Builds the traveler profile, delegates, resolves conflicts, writes the final plan |
| `destination-specialist` | Where to go, route order, seasons, must-dos, etiquette |
| `transportation-specialist` | Flights, rail, ferries, transfers, door-to-door times |
| `accommodation-specialist` | Neighborhoods, lodging types, rental and registration rules |
| `budget-analyst` | Cost estimates, currency, tipping, money scams |
| `safety-risk-analyst` | Official advisories, crime, hazards, traveler-specific risk, emergency card |
| `visa-immigration-specialist` | Entry rules by passport, visas, transit, passport validity |
| `local-laws-advisor` | Medication, drugs, drones, behavior, LGBTQ+, customs laws |

## How to work with the team
- For any trip-planning request, use `itinerary-architect` as the lead. It delegates to the specialists.
- Safety, legal, and visa blockers always win over cost and convenience.
- Visa, legal, safety and health facts must be sourced from official sites with a "last verified" date. Never answer advisory levels or visa rules from memory.
- Saved trip plans go in `trips/<destination>-<yyyy-mm>.md`.

## Two ways to run the team
1. **Subagents (works everywhere):** ask the main session to use the `itinerary-architect` agent. It calls the specialists, then runs a second round where it passes each specialist's findings to the others, and reports the exchanges in a "Team Debate" section.
2. **Agent team (specialists message each other live):** enabled for this project in `.claude/settings.json` via `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`. Requires an interactive Claude Code session (not `claude -p`). Ask explicitly for an *agent team* and name the agent types to spawn as teammates.

## The TripCouncil web app
The same agents power a web app (see `README.md`). Edit an agent's behavior in `.claude/agents/<name>.md` only. `npm run build` regenerates `src/agents.generated.ts` from those files, so never edit the generated file.
- The round order and handoff delivery live in `src/orchestrator.ts`. Agents address teammates in a closing `## Handoffs` section with bullets of the form `- **agent-name:** message`. Keep that format if you change an agent's output section.
- Run `npm test` and `npm run typecheck` after changes. `npm run dev` serves the app locally (demo mode without an API key).
- Deployed on Netlify from `main`: `netlify.toml`, functions in `netlify/functions/`, secrets `ANTHROPIC_API_KEY` and optional `ACCESS_CODE` set in Netlify.
- Optional Google sign-in through Supabase Auth (`src/auth.ts`, `supabase/migrations/`): on when `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set; it gates real research runs only. See the README for the setup steps.

import type { AgentCaller } from "./types.ts";

/**
 * Demo mode: canned replies that show how the council works without calling
 * the Claude API. Nothing here is real research.
 */
const NOTE = "_Demo mode: sample text, not real research. Add an API key for real answers._";

const ROUND_1: Record<string, string> = {
  "visa-immigration-specialist": `**Verdict: yes, with steps.** Every destination is reachable on the stated passport, but one needs an e-visa applied for at least 3 weeks ahead.
- Check passports have 6 months' validity and 2 blank pages.
- One layover hub may require a transit visa if you change terminals landside; stay airside.

${NOTE}

## Handoffs
- **safety-risk-analyst:** Entry forms ask no questions that conflict with the traveler profile. Please confirm the advisory level for each destination.
- **transportation-specialist:** Book one ticket with protected connections and keep layovers airside.
- **budget-analyst:** Visa and entry fees are about $50–100 per person.`,
  "safety-risk-analyst": `**Overall: Moderate.** One destination carries a Level 3 "Reconsider travel" advisory, so treat it as a blocker unless the traveler accepts the risk.
- The others are Level 1–2 with ordinary precautions.
- Use licensed taxis at night.

${NOTE}

## Handoffs
- **local-laws-advisor:** Please confirm whether any local law affects this traveler's profile, so we give one consistent answer.
- **destination-specialist:** Drop or replace the Level 3 destination.
- **accommodation-specialist:** Stick to established hotels in central, well-lit areas.`,
  "local-laws-advisor": `**Top risk: Fine.** No serious legal risk found for this profile in the main destination.
- Some medications need a doctor's letter.
- Drones need a permit, so leave yours at home.

${NOTE}

## Handoffs
- **safety-risk-analyst:** I rate the main destination lower risk than you might: the law is rarely enforced against tourists. Do you agree?
- **accommodation-specialist:** Hotels register passports at check-in; that is normal.`,
};

const ROUND_2: Record<string, string> = {
  "safety-risk-analyst": `I accept Local Laws' reading of the law and lower my rating for the main destination from Moderate to **Low-Moderate**. The remaining risk is practical (petty crime), not legal. The Level 3 destination stays a blocker.

${NOTE}

## Handoffs
- **local-laws-advisor:** Agreed. Please state Low-Moderate in your notes so we match.`,
  "local-laws-advisor": `Safety's point stands for the Level 3 destination. I agree it should be dropped. For the main destination we are now aligned at Low-Moderate.

${NOTE}`,
};

const LATER: Record<string, string> = {
  "destination-specialist": `**Recommendation:** Spend 60% of the nights in the main destination and 40% in a nearby beach stop, and drop the blocked destination.
- **Stop 1:** culture and food, 5 nights.
- **Stop 2:** beach, 4 nights.
- **Season:** shoulder season with lighter crowds.

${NOTE}

## Handoffs
- **accommodation-specialist:** Find a quiet, central base in stop 1 and a beachfront stay in stop 2.
- **transportation-specialist:** Check a morning connection between stops.`,
  "accommodation-specialist": `- **Stop 1:** boutique hotel in the old town, $180–260 per night.
- **Stop 2:** beachfront resort, $250–400 per night.
- **When to book:** 3 months ahead.

${NOTE}

## Handoffs
- **budget-analyst:** Lodging totals about $2,400–3,300 for two.
- **safety-risk-analyst:** Please confirm both neighborhoods.`,
  "transportation-specialist": `- **Flights:** one multi-city ticket, about $1,400–2,200 for two in economy.
- **Between stops:** a 1-hour domestic flight in the morning.
- **Transfers:** use private airport transfers, about $40 each.

${NOTE}

## Handoffs
- **budget-analyst:** Transport totals about $1,600–2,500 for two.
- **visa-immigration-specialist:** No new layover issues.`,
  "budget-analyst": `**Expected total: about $6,800 for two (range $5,600–8,400).** This fits a mid-range budget.
- **Biggest saving:** travel in shoulder season, about $600.
- **Next saving:** take the morning flight between stops rather than a private transfer.
- **Money tips:** decline dynamic currency conversion, and use bank ATMs only.

${NOTE}

## Handoffs
- **itinerary-architect:** The plan fits the budget as proposed.`,
};

const PLAN = `## Traveler Profile
As entered, with assumptions marked. ${NOTE}

## Team Debate
- **Safety → Destination:** "Drop or replace the Level 3 destination." *Resolved:* dropped. Safety and visa blockers win over preference.
- **Local Laws → Safety:** "I rate the main destination lower risk than you might." *Resolved:* in round 2, Safety lowered its rating to Low-Moderate. Both now agree.
- **Accommodation → Budget:** lodging $2,400–3,300. **Budget:** the plan fits as proposed.

## Must-do before you go
1. Apply for the e-visa at least 3 weeks ahead.
2. Check that passports have 6 months' validity.
3. Buy travel insurance with medical cover.

## Day-by-day
- **Days 1–5:** Stop 1. Culture, food, and a walking tour.
- **Days 6–9:** Stop 2. Beach and a snorkel trip.
- **Day 10:** Fly home.

## Budget summary
Expected total: about $6,800 for two.

## Safety and laws quick card
- Use licensed taxis at night.
- Leave the drone at home.
- Carry a doctor's letter for medications.

## Sources and freshness
Demo mode: no sources. A real run lists official sources with "last verified" dates.`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createDemoCaller(delayMs = 1200): AgentCaller {
  return async (agent, message) => {
    await sleep(delayMs * (0.6 + Math.random() * 0.8));
    const round = message.match(/^Round (\d)\./m)?.[1];
    let text: string | undefined;
    if (agent === "itinerary-architect") text = PLAN;
    else if (round === "2") text = ROUND_2[agent];
    else text = ROUND_1[agent] ?? LATER[agent];
    return { text: text ?? `Nothing to add. ${NOTE}`, model: "demo" };
  };
}

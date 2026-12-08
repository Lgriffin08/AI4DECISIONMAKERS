import { formatInbox, parseHandoffs, type Handoff } from "./handoffs.ts";
import { formatProfile } from "./profile.ts";
import type { AgentCaller, AgentStatus, RunEvent, TravelerProfile } from "./types.ts";

export const TEAM = [
  "itinerary-architect",
  "visa-immigration-specialist",
  "safety-risk-analyst",
  "local-laws-advisor",
  "destination-specialist",
  "accommodation-specialist",
  "transportation-specialist",
  "budget-analyst",
] as const;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type Emit = (event: DistributiveOmit<RunEvent, "at">) => Promise<void>;

const GATEKEEPERS = ["visa-immigration-specialist", "safety-risk-analyst", "local-laws-advisor"];

/**
 * Runs the travel council in rounds. Each specialist ends its report with
 * handoffs to named teammates; the coordinator delivers those messages in the
 * next round that teammate takes part in, so agents react to each other.
 */
export async function runCouncil(profile: TravelerProfile, call: AgentCaller, emit: Emit, today: string): Promise<string> {
  const brief = formatProfile(profile, today);
  const reports = new Map<string, string>();
  const handoffs: Handoff[] = [];
  const delivered = new Set<Handoff>();

  for (const agent of TEAM) await emit({ type: "status", agent, status: "waiting" });

  const setStatus = (agent: string, status: AgentStatus, note?: string) => emit({ type: "status", agent, status, note });

  /** Messages for this agent that it has not received yet. */
  const takeInbox = (agent: string): string => {
    const pending = handoffs.filter((h) => h.to === agent && !delivered.has(h));
    pending.forEach((h) => delivered.add(h));
    return formatInbox(agent, pending);
  };

  const reportsFrom = (agents: string[]): string =>
    agents
      .filter((a) => reports.has(a))
      .map((a) => `<report from="${a}">\n${reports.get(a)}\n</report>`)
      .join("\n\n");

  /** Runs one agent, records its report and handoffs, and never throws for a specialist. */
  async function consult(agent: string, round: number, message: string, append = false): Promise<void> {
    await setStatus(agent, "working");
    try {
      const reply = await call(agent, message);
      const previous = reports.get(agent);
      reports.set(agent, append && previous ? `${previous}\n\n### Round ${round} reply to teammates\n${reply.text}` : reply.text);
      await emit({ type: "report", agent, round, text: reply.text });
      for (const h of parseHandoffs(agent, reply.text, [...TEAM])) {
        handoffs.push(h);
        await emit({ type: "handoff", from: h.from, to: h.to, text: h.text });
      }
      await setStatus(agent, "done");
    } catch (err) {
      const note = err instanceof Error ? err.message : String(err);
      if (!reports.has(agent)) reports.set(agent, `(This specialist failed and has no report: ${note})`);
      await setStatus(agent, "failed", note);
    }
  }

  const inboxBlock = (agent: string): string => {
    const inbox = takeInbox(agent);
    return inbox ? `\n\nMessages delivered to you from teammates:\n<messages>\n${inbox}\n</messages>` : "";
  };

  // Round 1: anything that could rule a destination out.
  await emit({
    type: "round",
    round: 1,
    title: "Can this trip happen?",
    detail: "Visa, Safety and Local Laws check every destination in parallel. A blocker here beats cost and convenience.",
  });
  await Promise.all(
    GATEKEEPERS.map((agent) =>
      consult(
        agent,
        1,
        `${brief}\n\nRound 1. Check every destination the traveler mentions (or the obvious candidates if they named none). Flag blockers first. End with Handoffs to the teammates who need your findings.`,
      ),
    ),
  );

  // Round 2: the gatekeepers read each other's messages and confirm or revise.
  const crossChecks = GATEKEEPERS.filter((a) => handoffs.some((h) => h.to === a && GATEKEEPERS.includes(h.from)));
  await emit({
    type: "round",
    round: 2,
    title: "Cross-check",
    detail: crossChecks.length
      ? "Visa, Safety and Local Laws reply to each other's messages and settle disagreements."
      : "No messages between Visa, Safety and Local Laws needed a reply.",
  });
  await Promise.all(
    crossChecks.map((agent) => {
      const inbox = takeInbox(agent);
      return consult(
        agent,
        2,
        `${brief}\n\nRound 2. Your round 1 report:\n<your_report>\n${reports.get(agent)}\n</your_report>\n\nTeammates sent you these messages:\n<messages>\n${inbox}\n</messages>\n\nReply to them. Say plainly where you agree, where you revise your rating and why, and where you still disagree. Under 250 words, then a Handoffs section for anyone who needs your answer. Your previous report stays on record, so only give what changed.`,
        true,
      );
    }),
  );

  // Round 3: the route, shaped by what the gatekeepers found.
  await emit({
    type: "round",
    round: 3,
    title: "Route",
    detail: "Destination proposes where to go and in what order, working around the blockers.",
  });
  await consult(
    "destination-specialist",
    3,
    `${brief}\n\nRound 3. Findings so far from Visa, Safety and Local Laws:\n${reportsFrom(GATEKEEPERS)}${inboxBlock("destination-specialist")}\n\nPropose the route: recommended option, nights per stop, season notes, highlights and skips. Respect every blocker. End with Handoffs for Accommodation, Transportation and anyone who must check an alternative.`,
  );

  // Round 4: where to stay and how to get around, in parallel.
  await emit({
    type: "round",
    round: 4,
    title: "Stays and transport",
    detail: "Accommodation and Transportation build on the route, with Safety's and Laws' flags in hand.",
  });
  const context4 = reportsFrom([...GATEKEEPERS, "destination-specialist"]);
  await Promise.all(
    (["accommodation-specialist", "transportation-specialist"] as const).map((agent) =>
      consult(
        agent,
        4,
        `${brief}\n\nRound 4. Reports from your teammates:\n${context4}${inboxBlock(agent)}\n\nGive your recommendations for the proposed route with price ranges. End with Handoffs, including your price totals for budget-analyst.`,
      ),
    ),
  );

  // Round 5: the budget check.
  await emit({
    type: "round",
    round: 5,
    title: "Budget check",
    detail: "Budget prices everyone's proposals against the traveler's budget and proposes cuts.",
  });
  await consult(
    "budget-analyst",
    5,
    `${brief}\n\nRound 5. Reports from your teammates:\n${reportsFrom(["destination-specialist", "accommodation-specialist", "transportation-specialist", "visa-immigration-specialist"])}${inboxBlock("budget-analyst")}\n\nPrice the plan (low / expected / high), say whether it fits the budget, and if not, the cuts in order. Cheaper options must not override a Safety or Laws flag. End with Handoffs.`,
  );

  // Round 6: the lead settles disagreements and writes the plan.
  await emit({
    type: "round",
    round: 6,
    title: "Final plan",
    detail: "The Itinerary Architect settles the disagreements and writes the plan.",
  });
  await setStatus("itinerary-architect", "working");
  const log = handoffs.map((h) => `- ${h.from} → ${h.to}: ${h.text}`).join("\n") || "(no messages)";
  const specialists = TEAM.filter((a) => a !== "itinerary-architect");
  try {
    const reply = await call(
      "itinerary-architect",
      `${brief}\n\nThe coordinator has already run your team for you (your Step 2 is done). Every specialist's latest report is below, followed by the log of messages they sent each other. Do Step 3 (resolve conflicts) and Step 4 (deliver) from your instructions.\n\n${reportsFrom(specialists)}\n\n<message_log>\n${log}\n</message_log>\n\nWrite the full plan in your output format. In the Team Debate section, quote who told whom what and how each disagreement was resolved. Mark facts a specialist could not verify. At most about 1,800 words. Do not include a Handoffs section.`,
    );
    await emit({ type: "plan", text: reply.text });
    await setStatus("itinerary-architect", "done");
    return reply.text;
  } catch (err) {
    const note = err instanceof Error ? err.message : String(err);
    await setStatus("itinerary-architect", "failed", note);
    throw err;
  }
}

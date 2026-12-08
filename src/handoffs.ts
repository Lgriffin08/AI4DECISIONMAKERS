export interface Handoff {
  from: string;
  to: string;
  text: string;
}

const HEADING = /^[\s#*\d.]*handoffs?\b/i;
const NEXT_HEADING = /^\s*(?:#{1,6}\s+\S|\*\*[^*]+\*\*\s*$|\d+\.\s+\**[A-Z])/;

/**
 * Finds the "Handoffs" section an agent ends its report with and turns each bullet
 * addressed to a known teammate into a Handoff. A bullet may name several
 * teammates ("safety-risk-analyst / local-laws-advisor: ...").
 */
export function parseHandoffs(from: string, report: string, knownAgents: string[]): Handoff[] {
  const lines = report.split("\n");
  const start = lines.findIndex((l) => HEADING.test(l));
  if (start === -1) return [];

  const handoffs: Handoff[] = [];
  let current: { to: string[]; text: string } | null = null;
  const flush = () => {
    if (!current) return;
    const text = current.text.trim();
    if (text) for (const to of current.to) handoffs.push({ from, to, text });
    current = null;
  };

  for (const line of lines.slice(start + 1)) {
    if (NEXT_HEADING.test(line) && !/^\s*[-*]\s/.test(line)) break;
    // Top-level bullets start a message; indented sub-bullets continue the current one.
    const bullet = line.match(/^ ?[-*]\s+(.*)$/);
    if (bullet) {
      flush();
      const body = bullet[1];
      const colon = body.indexOf(":");
      if (colon === -1) continue;
      const label = body.slice(0, colon).toLowerCase();
      const to = knownAgents.filter((a) => a !== from && label.includes(a));
      if (to.length === 0) continue;
      current = { to, text: body.slice(colon + 1).replace(/^\**\s*/, "") };
    } else if (current && line.trim()) {
      current.text += " " + line.trim();
    }
  }
  flush();
  return handoffs;
}

/** Handoffs addressed to one agent, formatted as a message from the coordinator. */
export function formatInbox(to: string, handoffs: Handoff[]): string {
  const mine = handoffs.filter((h) => h.to === to);
  if (mine.length === 0) return "";
  return mine.map((h) => `From ${h.from}: ${h.text}`).join("\n\n");
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { formatInbox, parseHandoffs } from "../src/handoffs.ts";

const TEAM = ["safety-risk-analyst", "local-laws-advisor", "budget-analyst", "itinerary-architect"];

test("parses bold bullets under a Handoffs heading", () => {
  const report = `Some findings.

## Handoffs
- **local-laws-advisor:** Please confirm the cohabitation article.
- **budget-analyst:** Visa costs $30 each.

## Sources
- https://example.gov`;
  const h = parseHandoffs("safety-risk-analyst", report, TEAM);
  assert.deepEqual(h, [
    { from: "safety-risk-analyst", to: "local-laws-advisor", text: "Please confirm the cohabitation article." },
    { from: "safety-risk-analyst", to: "budget-analyst", text: "Visa costs $30 each." },
  ]);
});

test("one bullet can address several teammates, and continuation lines are kept", () => {
  const report = `**5. Handoffs**
- safety-risk-analyst / budget-analyst: first line
  second line`;
  const h = parseHandoffs("local-laws-advisor", report, TEAM);
  assert.equal(h.length, 2);
  assert.equal(h[0].text, "first line second line");
  assert.deepEqual(h.map((x) => x.to), ["safety-risk-analyst", "budget-analyst"]);
});

test("ignores unknown recipients, self-addressed bullets and reports without handoffs", () => {
  assert.deepEqual(parseHandoffs("budget-analyst", "No handoffs here.", TEAM), []);
  const h = parseHandoffs("budget-analyst", "## Handoffs\n- **budget-analyst:** me\n- **someone-else:** x", TEAM);
  assert.deepEqual(h, []);
});

test("formatInbox only includes messages for the recipient", () => {
  const inbox = formatInbox("budget-analyst", [
    { from: "a", to: "budget-analyst", text: "hello" },
    { from: "b", to: "local-laws-advisor", text: "not for you" },
  ]);
  assert.equal(inbox, "From a: hello");
});

test("indented sub-bullets stay part of the message", () => {
  const report = `**Handoffs**
- **budget-analyst:** nightly totals for two.
    - Ubud: $1,350-3,900.
    - Baa: $7,800-24,000.
- **local-laws-advisor:** confirm the Maldives wording.`;
  const h = parseHandoffs("safety-risk-analyst", report, TEAM);
  assert.equal(h.length, 2);
  assert.match(h[0].text, /Ubud: \$1,350-3,900\. - Baa/);
});

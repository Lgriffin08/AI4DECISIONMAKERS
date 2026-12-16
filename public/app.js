import { marked } from "/vendor/marked.esm.js";
import DOMPurify from "/vendor/purify.es.mjs";

const AGENTS = {
  "itinerary-architect": { label: "Itinerary Architect", short: "Architect", icon: "🧭", color: "purple", role: "Lead: settles disputes, writes the plan" },
  "visa-immigration-specialist": { label: "Visa & Immigration", short: "Visa", icon: "🛂", color: "cyan", role: "Entry rules for your passport" },
  "safety-risk-analyst": { label: "Safety & Risk", short: "Safety", icon: "🛡️", color: "red", role: "Advisories, crime, hazards" },
  "local-laws-advisor": { label: "Local Laws", short: "Laws", icon: "⚖️", color: "pink", role: "Laws that catch tourists out" },
  "destination-specialist": { label: "Destination", short: "Destination", icon: "🗺️", color: "green", role: "Where to go and in what order" },
  "accommodation-specialist": { label: "Accommodation", short: "Stays", icon: "🏨", color: "orange", role: "Where to stay, check-in rules" },
  "transportation-specialist": { label: "Transportation", short: "Transport", icon: "✈️", color: "blue", role: "Flights, transfers, timing" },
  "budget-analyst": { label: "Budget", short: "Budget", icon: "💰", color: "yellow", role: "Costs, money, tipping" },
};

const EXAMPLES = {
  honeymoon: {
    request: "My husband and I are a same-sex couple planning a 2-week honeymoon. We're torn between Zanzibar, Bali and the Maldives. Where should we go and where should we stay?",
    passports: "US (both)", departureCity: "Miami", when: "September 2027", nights: "14 nights",
    party: "Married male couple, 30s", budget: "Luxury, about $20,000–30,000 total for two",
    interests: "Beaches, privacy, great food, some culture and wildlife; relaxed pace",
    constraints: "Same-sex married couple. No health conditions or medications.",
  },
  japan: {
    request: "12 days in Japan for the cherry blossoms. I want to fly my DJI drone in Kyoto. Plan it.",
    passports: "US", departureCity: "Miami", when: "Late March 2027", nights: "12 nights",
    party: "Solo traveler, 30s", budget: "Mid-range, about $5,000", interests: "Cherry blossoms, temples, food, photography",
    constraints: "I take Adderall daily. I vape.",
  },
  europe: {
    request: "3 weeks in Paris, Amsterdam and Barcelona, with a 3-day stopover in Dubai on the way back. What's realistic and what do I need to do first?",
    passports: "Nigerian", departureCity: "Lagos", when: "July 2027", nights: "21 nights plus 3 in Dubai",
    party: "Solo traveler, 20s", budget: "$4,000 all-in", interests: "Museums, nightlife, food", constraints: "",
  },
  seasia: {
    request: "4 weeks backpacking overland Bangkok → Laos → Vietnam → Cambodia. Build the route.",
    passports: "Canadian", departureCity: "Toronto", when: "January 2027", nights: "28 nights",
    party: "Solo female traveler, 20s", budget: "About $50 per day plus flights", interests: "Street food, temples, nature, meeting people",
    constraints: "Traveling alone as a woman.",
  },
};

const STATUS_TEXT = { waiting: "at the gate", working: "researching…", done: "stamped ✓", failed: "missed flight" };

const $ = (sel) => document.querySelector(sel);
const form = $("#trip-form");
const feed = $("#feed");
const state = { runId: null, seen: 0, timer: null, planText: "", settings: { liveAvailable: false, accessCodeRequired: false } };

const md = (text) => DOMPurify.sanitize(marked.parse(text ?? "", { breaks: false }));
const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
};
const agentTag = (name) => {
  const a = AGENTS[name] ?? { short: name, icon: "•", color: "gray" };
  return el("span", { class: `agent-tag c-${a.color}` }, `${a.icon} ${a.short}`);
};

// ---------- setup ----------

async function loadSettings() {
  try {
    const res = await fetch("/api/settings");
    if (res.ok) state.settings = await res.json();
  } catch {
    /* settings are optional; default to demo */
  }
  const live = form.querySelector('input[value="live"]');
  const demo = form.querySelector('input[value="demo"]');
  if (state.settings.liveAvailable) live.checked = true;
  else {
    demo.checked = true;
    live.disabled = true;
    $("#live-unavailable").hidden = false;
  }
  toggleAccessCode();
}

function toggleAccessCode() {
  const live = form.querySelector('input[value="live"]').checked;
  $("#access-code-row").hidden = !(live && state.settings.accessCodeRequired);
}

form.addEventListener("change", (e) => {
  if (e.target.name === "mode") toggleAccessCode();
});

document.querySelectorAll("[data-example]").forEach((btn) =>
  btn.addEventListener("click", () => {
    const ex = EXAMPLES[btn.dataset.example];
    for (const [k, v] of Object.entries(ex)) form.elements[k].value = v;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }),
);

// ---------- starting a run ----------

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("#form-error");
  err.hidden = true;
  const data = Object.fromEntries(new FormData(form));
  if (!data.request?.trim() || !data.passports?.trim()) {
    err.textContent = "Please describe the trip and give your passport nationality.";
    err.hidden = false;
    return;
  }
  const { mode, accessCode, ...profile } = data;
  const id = crypto.randomUUID();
  $("#submit").disabled = true;
  try {
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, profile, demo: mode === "demo", accessCode }),
    });
    if (res.status === 429) throw new Error("Too many trips started from here in the last minute. Please wait a moment and try again.");
    if (!res.ok && res.status !== 202) throw new Error(`The server answered ${res.status}. Please try again.`);
    location.hash = `run=${id}`;
    startWatching(id);
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  } finally {
    $("#submit").disabled = false;
  }
});

// ---------- watching a run ----------

function resetCouncil() {
  feed.replaceChildren();
  const roster = $("#roster");
  roster.replaceChildren(
    ...Object.entries(AGENTS).map(([name, a]) =>
      el(
        "li",
        { id: `r-${name}`, class: `roster-item c-${a.color}`, "data-status": "waiting" },
        el("span", { class: "avatar" }, a.icon),
        el("span", { class: "who" }, el("strong", {}, a.label), el("small", {}, a.role)),
        el("span", { class: "status" }, STATUS_TEXT.waiting),
        el("span", { class: "stamp-mark", "aria-hidden": "true" }, "APPROVED"),
      ),
    ),
  );
  $("#plan").hidden = true;
  $("#plan-body").replaceChildren();
  state.planText = "";
  state.seen = 0;
}

function startWatching(id) {
  clearTimeout(state.timer);
  state.runId = id;
  resetCouncil();
  $("#intro").hidden = true;
  form.hidden = true;
  $("#council").hidden = false;
  setRunStatus("queued");
  $("#council").scrollIntoView({ behavior: "smooth" });
  poll();
}

async function poll() {
  const id = state.runId;
  let done = false;
  try {
    const res = await fetch(`/api/status?id=${id}&since=${state.seen}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (id !== state.runId) return;
      data.events.forEach(renderEvent);
      state.seen += data.events.length;
      setRunStatus(data.status, data.demo);
      done = data.status === "done" || data.status === "failed";
    }
  } catch {
    /* network blip: keep polling */
  }
  if (!done && id === state.runId) state.timer = setTimeout(poll, 2500);
}

function setRunStatus(status, demo) {
  const pill = $("#run-status");
  const labels = { queued: "BOARDING", running: "IN FLIGHT ✈", done: "LANDED ✓", failed: "DELAYED" };
  pill.textContent = (labels[status] ?? status.toUpperCase()) + (demo ? " · DEMO" : "");
  pill.dataset.status = status;
}

function renderEvent(ev) {
  switch (ev.type) {
    case "status": {
      const item = document.getElementById(`r-${ev.agent}`);
      if (item) {
        item.dataset.status = ev.status;
        item.querySelector(".status").textContent = STATUS_TEXT[ev.status] ?? ev.status;
        if (ev.note) item.title = ev.note;
      }
      if (ev.status === "failed") {
        feed.append(el("li", { class: "event warn" }, agentTag(ev.agent), ` couldn't finish: ${ev.note ?? "unknown error"}. The team carries on without this report.`));
      }
      break;
    }
    case "round":
      feed.append(
        el(
          "li",
          { class: "event round" },
          el("span", { class: "leg-plane", "aria-hidden": "true" }, "✈"),
          el("span", { class: "round-num" }, `Leg ${ev.round}`),
          el("strong", {}, ev.title),
          el("p", {}, ev.detail),
        ),
      );
      break;
    case "report": {
      const details = el(
        "details",
        { class: "report" },
        el("summary", {}, agentTag(ev.agent), ev.round === 2 ? " 💬 replied to teammates" : " 📄 filed a field report"),
        el("div", { class: "markdown", html: md(ev.text) }),
      );
      feed.append(el("li", { class: "event" }, details));
      break;
    }
    case "handoff":
      feed.append(
        el(
          "li",
          { class: "event handoff" },
          el(
            "div",
            { class: "postcard" },
            el("div", { class: "route" }, agentTag(ev.from), el("span", { class: "arrow", "aria-label": "to" }, "✈"), agentTag(ev.to)),
            el("div", { class: "postcard-text markdown", html: md(ev.text) }),
            el("span", { class: "postmark", "aria-hidden": "true" }, AGENTS[ev.from]?.icon ?? "✉️"),
          ),
        ),
      );
      break;
    case "plan":
      state.planText = ev.text;
      $("#plan-body").innerHTML = md(ev.text);
      $("#plan").hidden = false;
      feed.append(el("li", { class: "event done" }, "🎉 ", agentTag("itinerary-architect"), " delivered your itinerary. ", el("a", { href: "#plan" }, "Open it below ↓")));
      break;
    case "error":
      feed.append(el("li", { class: "event error" }, `The run stopped: ${ev.message}`));
      if (!document.getElementById("start-over")) {
        const again = el("button", { type: "button", class: "primary", id: "start-over" }, "Start over");
        again.addEventListener("click", () => $("#new-trip").click());
        feed.append(el("li", { class: "event" }, again));
      }
      break;
  }
}

// ---------- plan actions ----------

$("#copy-plan").addEventListener("click", async (e) => {
  await navigator.clipboard.writeText(state.planText);
  e.target.textContent = "Copied";
  setTimeout(() => (e.target.textContent = "Copy"), 1500);
});

$("#download-plan").addEventListener("click", () => {
  const blob = new Blob([state.planText], { type: "text/markdown" });
  const a = el("a", { href: URL.createObjectURL(blob), download: "tripcouncil-plan.md" });
  a.click();
  URL.revokeObjectURL(a.href);
});

$("#new-trip").addEventListener("click", () => {
  clearTimeout(state.timer);
  state.runId = null;
  location.hash = "";
  $("#council").hidden = true;
  $("#plan").hidden = true;
  $("#intro").hidden = false;
  form.hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// ---------- install as an app ----------

function setupInstall() {
  const button = $("#install-app");
  const hint = $("#ios-hint");
  const installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (installed) return;

  // Chrome, Edge and Android: the browser offers an install prompt we can trigger from our button.
  let deferred = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    button.hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    button.hidden = true;
  });

  // iPhone and iPad Safari have no install prompt: show how to add it to the Home Screen instead.
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isIOS) button.hidden = false;

  button.addEventListener("click", async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      button.hidden = true;
    } else if (isIOS) {
      hint.hidden = !hint.hidden;
    }
  });
  $("#ios-hint-close").addEventListener("click", () => (hint.hidden = true));
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
setupInstall();

// ---------- boot ----------

await loadSettings();
const resume = location.hash.match(/run=([0-9a-f-]{36})/);
if (resume) startWatching(resume[1]);
